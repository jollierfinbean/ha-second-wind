// Home Assistant WebSocket API client.
// https://developers.home-assistant.io/docs/api/websocket
import { t } from "./i18n.js";

// "https://ha.example.com:8443/" → "ha.example.com:8443"
export function hostOf(url) {
  return url.replace(/^[a-z]+:\/\//i, "").replace(/\/.*$/, "");
}

// "iOS 9" / "Android 6.0" when this device is likely too old to trust current https
// certificates (Let's Encrypt needs iOS 10+ / Android 7.1+), else null.
function oldDeviceName() {
  var ua = navigator.userAgent;
  var ios = /\bOS (\d+)_\d+.* like Mac OS X/.exec(ua);
  if (ios && +ios[1] < 10) return "iOS " + ios[1];
  var android = /Android (\d+)(?:\.(\d+))?/.exec(ua);
  if (android && (+android[1] < 7 || (+android[1] === 7 && +(android[2] || 0) < 1))) {
    return "Android " + android[1] + (android[2] ? "." + android[2] : "");
  }
  return null;
}

/** Likely reasons why a connection to url could not be opened, for the settings panel. */
function unreachableHelp(url) {
  var secure = /^(https|wss):/i.test(url);
  var old = oldDeviceName();
  if (secure && old) return [t("help.oldDevice", old), t("help.certificate"), t("help.unreachable")].join("\n\n");
  if (secure) return [t("help.unreachable"), t("help.certificate")].join("\n\n");
  return t("help.unreachable");
}

export function wsUrlFrom(base) {
  // No URL constructor: it is missing on some old browsers and core-js does not add it automatically.
  var url = base.trim().replace(/\/+$/, "");
  if (/^https:\/\//i.test(url)) url = "wss://" + url.slice(8);
  else if (/^http:\/\//i.test(url)) url = "ws://" + url.slice(7);
  else if (!/^wss?:\/\//i.test(url)) throw new Error(t("err.urlScheme"));
  return url + "/api/websocket";
}

// Heartbeat: a connection can die without the browser noticing (Wi-Fi drops, a sleeping tablet),
// so ping regularly and reconnect when the pong does not arrive in time.
var PING_INTERVAL = 30000;
var PONG_TIMEOUT = 10000;

export class HAConnection {
  // subs: a list shared by every connection (see subscribe()), so subscriptions survive a
  // reconnect or a new connection from the settings panel.
  constructor({ url, token, subs, onStatus, onReady, onStateChanged, onAuthInvalid }) {
    this.url = url;
    this.token = token;
    this.onStatus = onStatus;
    this.onReady = onReady;
    this.onStateChanged = onStateChanged;
    this.onAuthInvalid = onAuthInvalid;
    this.ws = null;
    this.msgId = 1;
    this.pending = new Map();
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.pongTimer = null;
    this.closed = false;
    this.authed = false;
    this.failures = 0; // connection attempts in a row that never opened
    this.stateSubId = null; // id of the state_changed subscription
    this.subs = subs || [];
  }

  /**
   * Keep a subscription (e.g. weather/subscribe_forecast) alive: it is sent now if connected and
   * again after every reconnect. onEvent gets each event's "event" object. Returns unsubscribe().
   */
  subscribe(msg, onEvent, onError) {
    var sub = { msg: msg, onEvent: onEvent, onError: onError, id: null, conn: null };
    this.subs.push(sub);
    if (this.authed) this._startSub(sub);
    var subs = this.subs;
    return function () {
      var i = subs.indexOf(sub);
      if (i !== -1) subs.splice(i, 1);
      if (sub.id != null && sub.conn && sub.conn.authed) {
        sub.conn.send({ type: "unsubscribe_events", subscription: sub.id }).catch(function () {});
      }
      sub.id = null;
    };
  }

  _startSub(sub) {
    var msg = {};
    for (var k in sub.msg) msg[k] = sub.msg[k];
    var p = this.send(msg);
    var id = msg.id; // set synchronously by send()
    sub.id = id;
    sub.conn = this;
    var self = this;
    p.catch(function (e) {
      // Ignore a request that a newer connection or an unsubscribe has replaced.
      if (sub.conn !== self || sub.id !== id) return;
      sub.id = null;
      // A connection closing rejects pending requests too; that subscription is simply
      // started again after the reconnect, so it is not an error.
      if (self.authed && sub.onError) sub.onError(e);
    });
  }

  connect() {
    clearTimeout(this.reconnectTimer);
    this.onStatus("wait", t("status.connecting"));

    var ws;
    try {
      ws = new WebSocket(wsUrlFrom(this.url));
    } catch (e) {
      this.onStatus("err", t("err.invalidUrl", e.message));
      return;
    }
    this.ws = ws;

    // Browsers do not tell why a WebSocket failed (certificate, DNS, refused…), but whether it
    // ever opened separates "cannot reach the server" from "the connection dropped".
    var opened = false;
    ws.onopen = () => { opened = true; };
    ws.onmessage = (ev) => this._handle(JSON.parse(ev.data));
    ws.onerror = () => {}; // always followed by onclose, which reports it
    ws.onclose = () => this._closed(ws, opened);
  }

  _closed(ws, opened) {
    if (this.ws !== ws) return; // an old socket closing late
    this.authed = false;
    this._stopHeartbeat();
    this._rejectAll();
    if (this.closed) return;
    if (opened) {
      this.failures = 0;
      this.onStatus("err", t("status.reconnecting"));
    } else {
      this.failures++;
      this.onStatus("err", t("status.unreachable", hostOf(this.url)), unreachableHelp(this.url), this.failures);
    }
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this.connect(), 5000);
  }

  close() {
    this.closed = true;
    this.authed = false;
    this._stopHeartbeat();
    clearTimeout(this.reconnectTimer);
    if (this.ws) this.ws.close();
  }

  /**
   * Ping now; reconnect if Home Assistant does not answer within PONG_TIMEOUT. Runs every
   * PING_INTERVAL, and main.js also calls it when the page becomes visible again.
   */
  checkAlive() {
    if (!this.authed || this.pongTimer) return; // not connected yet, or a ping is already out
    var ws = this.ws;
    this.pongTimer = setTimeout(() => {
      this.pongTimer = null;
      if (this.ws !== ws) return;
      console.warn("No pong from Home Assistant, reconnecting");
      // A dead socket may take minutes to fire onclose: stop listening to it and move on.
      ws.onclose = ws.onmessage = ws.onerror = null;
      try { ws.close(); } catch (e) { /* already closed */ }
      this._closed(ws, true);
    }, PONG_TIMEOUT);
    var done = () => {
      clearTimeout(this.pongTimer);
      this.pongTimer = null;
    };
    this.send({ type: "ping" }).then(done, done);
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    this.pingTimer = setInterval(() => this.checkAlive(), PING_INTERVAL);
  }

  _stopHeartbeat() {
    clearInterval(this.pingTimer);
    clearTimeout(this.pongTimer);
    this.pingTimer = null;
    this.pongTimer = null;
  }

  send(msg) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) {
        reject(new Error(t("err.notConnected")));
        return;
      }
      var id = this.msgId++;
      this.pending.set(id, { resolve, reject });
      msg.id = id;
      this.ws.send(JSON.stringify(msg));
    });
  }

  callService(domain, service, entityId, data) {
    var msg = { type: "call_service", domain, service, service_data: data || {} };
    // Without an entity (e.g. an action widget whose data holds entity_id) no target is sent.
    if (entityId) msg.target = { entity_id: entityId };
    return this.send(msg);
  }

  _rejectAll() {
    this.pending.forEach((p) => p.reject(new Error(t("err.closed"))));
    this.pending.clear();
  }

  _handle(msg) {
    switch (msg.type) {
      case "auth_required":
        this.ws.send(JSON.stringify({ type: "auth", access_token: this.token }));
        break;

      case "auth_invalid":
        this.close();
        this.onAuthInvalid(msg.message || t("err.invalidToken"));
        break;

      case "auth_ok": {
        this.onStatus("ok", t("status.connectedVersion", msg.ha_version));
        // Subscribe before fetching the states, so no change between the two is lost. HA answers
        // in order: events that arrive before the state list are already contained in it.
        var stateSub = { type: "subscribe_events", event_type: "state_changed" };
        this.send(stateSub).catch((e) => console.error(e));
        this.stateSubId = stateSub.id;
        this.send({ type: "get_states" })
          .then((list) => {
            // Subscription ids belong to one connection: start every subscription again.
            this.authed = true;
            this._startHeartbeat();
            this.subs.forEach((sub) => this._startSub(sub));
            this.onReady(list);
          })
          .catch((e) => console.error(e));
        break;
      }

      case "pong": {
        var ping = this.pending.get(msg.id);
        if (ping) {
          this.pending.delete(msg.id);
          ping.resolve();
        }
        break;
      }

      case "result": {
        var p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.success) p.resolve(msg.result);
          else p.reject(new Error((msg.error && msg.error.message) || t("err.unknown")));
        }
        break;
      }

      case "event": {
        for (var i = 0; i < this.subs.length; i++) {
          var sub = this.subs[i];
          if (sub.id === msg.id && sub.conn === this) {
            sub.onEvent(msg.event);
            return;
          }
        }
        var d = msg.event && msg.event.data;
        if (msg.id === this.stateSubId && d) this.onStateChanged(d.entity_id, d.new_state);
        break;
      }
    }
  }
}
