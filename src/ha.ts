// Home Assistant WebSocket API client.
// https://developers.home-assistant.io/docs/api/websocket
import { t } from "./i18n.ts";
import { openSocket } from "./socket.ts";
import type { ForecastItem, HassEntity, ServiceData } from "./types.ts";

export type StatusKind = "" | "ok" | "wait" | "err";
export type ForecastKind = "daily" | "hourly" | "twice_daily";

// ---------- Protocol ----------

/** Commands this client sends. send() adds the message id. */
export type HassCommand =
  | { type: "subscribe_events"; event_type: string }
  | { type: "unsubscribe_events"; subscription: number }
  | { type: "get_states" }
  | { type: "ping" }
  | { type: "call_service"; domain: string; service: string; service_data: ServiceData; target?: { entity_id: string } }
  | { type: "weather/subscribe_forecast"; entity_id: string; forecast_type: ForecastKind };

/** What a successful command resolves to. */
interface CommandResults {
  subscribe_events: null;
  unsubscribe_events: null;
  get_states: HassEntity[];
  ping: undefined;
  call_service: unknown;
  "weather/subscribe_forecast": null;
}

/** Commands that start a subscription, and the event each one delivers. */
interface SubscriptionEvents {
  subscribe_events: StateChangedEvent;
  "weather/subscribe_forecast": ForecastEvent;
}
export type SubscribeCommand = Extract<HassCommand, { type: keyof SubscriptionEvents }>;
export type EventOf<C extends SubscribeCommand> = SubscriptionEvents[C["type"]];

export interface StateChangedEvent {
  event_type: "state_changed";
  data: { entity_id: string; old_state: HassEntity | null; new_state: HassEntity | null };
}

export interface ForecastEvent {
  type: ForecastKind;
  forecast: ForecastItem[] | null;
}

/** Messages from Home Assistant that the client handles. */
type IncomingMessage =
  | { type: "auth_required" }
  | { type: "auth_invalid"; message?: string }
  | { type: "auth_ok"; ha_version: string }
  | { type: "pong"; id: number }
  | { type: "result"; id: number; success: boolean; result?: unknown; error?: { code?: string; message?: string } }
  | { type: "event"; id: number; event: unknown };

// ---------- Client ----------

interface Pending {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
}

/**
 * A subscription kept alive across reconnects (see HAConnection.subscribe()). The list is shared
 * by every connection, so subscriptions also survive a new connection from the settings panel.
 */
export interface Subscription {
  readonly cmd: SubscribeCommand;
  readonly onEvent: (event: unknown) => void;
  readonly onError: ((error: Error) => void) | undefined;
  /** Message id of the subscribe command on conn, while active. */
  id: number | null;
  conn: HAConnection | null;
}

export interface ConnectionOptions {
  url: string;
  token: string;
  subs: Subscription[];
  onStatus: (kind: StatusKind, text: string, detail?: string, failures?: number) => void;
  onReady: (states: HassEntity[]) => void;
  onStateChanged: (entityId: string, newState: HassEntity | null) => void;
  onAuthInvalid: (message: string) => void;
}

// "https://ha.example.com:8443/" → "ha.example.com:8443"
export function hostOf(url: string): string {
  return url.replace(/^[a-z]+:\/\//i, "").replace(/\/.*$/, "");
}

// "iOS 9" / "Android 6.0" when this device is likely too old to trust current https
// certificates (Let's Encrypt needs iOS 10+ / Android 7.1+), else null.
function oldDeviceName(): string | null {
  var ua = navigator.userAgent;
  var ios = /\bOS (\d+)_\d+.* like Mac OS X/.exec(ua);
  if (ios && ios[1] && +ios[1] < 10) return "iOS " + ios[1];
  var android = /Android (\d+)(?:\.(\d+))?/.exec(ua);
  if (!android || !android[1]) return null;
  var major = +android[1];
  var minor = +(android[2] || 0);
  if (major < 7 || (major === 7 && minor < 1)) return "Android " + android[1] + (android[2] ? "." + android[2] : "");
  return null;
}

/** Likely reasons why a connection to url could not be opened, for the settings panel. */
function unreachableHelp(url: string): string {
  var secure = /^(https|wss):/i.test(url);
  var old = oldDeviceName();
  if (secure && old) return [t("help.oldDevice", old), t("help.certificate"), t("help.unreachable")].join("\n\n");
  if (secure) return [t("help.unreachable"), t("help.certificate")].join("\n\n");
  return t("help.unreachable");
}

export function wsUrlFrom(base: string): string {
  // No URL constructor: it is missing on some old browsers and core-js does not add it automatically.
  var url = base.trim().replace(/\/+$/, "");
  if (/^https:\/\//i.test(url)) url = "wss://" + url.slice(8);
  else if (/^http:\/\//i.test(url)) url = "ws://" + url.slice(7);
  else if (!/^wss?:\/\//i.test(url)) throw new Error(t("err.urlScheme"));
  return url + "/api/websocket";
}

/** Why a URL cannot be connected to, as a message for the user; null if it can. */
export function checkUrl(url: string): string | null {
  // Browsers refuse ws:// from an https page (mixed content), with an unhelpful error.
  if (location.protocol === "https:" && /^(http|ws):/i.test(url)) return t("err.mixedContent");
  try {
    wsUrlFrom(url);
    return null;
  } catch (e) {
    return t("err.invalidUrl", (e as Error).message);
  }
}

// Heartbeat: a connection can die without the browser noticing (Wi-Fi drops, a sleeping tablet),
// so ping regularly and reconnect when the pong does not arrive in time.
var PING_INTERVAL = 30000;
var PONG_TIMEOUT = 10000;

export class HAConnection {
  private readonly url: string;
  private readonly token: string;
  private readonly subs: Subscription[];
  private readonly onStatus: ConnectionOptions["onStatus"];
  private readonly onReady: ConnectionOptions["onReady"];
  private readonly onStateChanged: ConnectionOptions["onStateChanged"];
  private readonly onAuthInvalid: ConnectionOptions["onAuthInvalid"];
  private ws: WebSocket | null = null;
  private msgId = 1;
  private pending = new Map<number, Pending>();
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  /** Authenticated and the first state list received: commands and subscriptions work. */
  private authed = false;
  /** Connection attempts in a row that never opened. */
  private failures = 0;
  /** Id of the state_changed subscription on the current socket. */
  private stateSubId: number | null = null;

  constructor(options: ConnectionOptions) {
    this.url = options.url;
    this.token = options.token;
    this.subs = options.subs;
    this.onStatus = options.onStatus;
    this.onReady = options.onReady;
    this.onStateChanged = options.onStateChanged;
    this.onAuthInvalid = options.onAuthInvalid;
  }

  /** True once authenticated and the states are loaded, until the connection drops. */
  isReady(): boolean {
    return this.authed;
  }

  /**
   * Keep a subscription (e.g. weather/subscribe_forecast) alive: it is sent now if connected and
   * again after every reconnect. onEvent gets each event's "event" object. Returns unsubscribe().
   */
  subscribe<C extends SubscribeCommand>(cmd: C, onEvent: (event: EventOf<C>) => void, onError?: (error: Error) => void): () => void {
    var sub: Subscription = {
      cmd: cmd,
      // Home Assistant sends the event shape that belongs to the command.
      onEvent: function (event) { onEvent(event as EventOf<C>); },
      onError: onError,
      id: null,
      conn: null,
    };
    this.subs.push(sub);
    if (this.authed) this.startSub(sub);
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

  private startSub(sub: Subscription) {
    var req = this.request(sub.cmd);
    var id = req.id;
    sub.id = id;
    sub.conn = this;
    req.result.catch((e: Error) => {
      // Ignore a request that a newer connection or an unsubscribe has replaced.
      if (sub.conn !== this || sub.id !== id) return;
      sub.id = null;
      // A connection closing rejects pending requests too; that subscription is simply
      // started again after the reconnect, so it is not an error.
      if (this.authed && sub.onError) sub.onError(e);
    });
  }

  connect() {
    clearTimeout(this.reconnectTimer);
    this.onStatus("wait", t("status.connecting"));

    var ws: WebSocket;
    try {
      ws = openSocket(wsUrlFrom(this.url));
    } catch (e) {
      this.onStatus("err", t("err.invalidUrl", (e as Error).message));
      return;
    }
    this.ws = ws;

    // Browsers do not tell why a WebSocket failed (certificate, DNS, refused…), but whether it
    // ever opened separates "cannot reach the server" from "the connection dropped".
    var opened = false;
    ws.onopen = () => { opened = true; };
    // The protocol is Home Assistant's; its messages are trusted to have these shapes.
    ws.onmessage = (ev) => this.handle(JSON.parse(String(ev.data)) as IncomingMessage);
    ws.onerror = () => {}; // always followed by onclose, which reports it
    ws.onclose = () => this.closedSocket(ws, opened);
  }

  private closedSocket(ws: WebSocket, opened: boolean) {
    if (this.ws !== ws) return; // an old socket closing late
    this.authed = false;
    this.stopHeartbeat();
    this.rejectAll();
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
    this.stopHeartbeat();
    clearTimeout(this.reconnectTimer);
    if (this.ws) this.ws.close();
  }

  /**
   * Ping now; reconnect if Home Assistant does not answer within PONG_TIMEOUT. Runs every
   * PING_INTERVAL, and main.ts also calls it when the page becomes visible again.
   */
  checkAlive() {
    if (!this.authed || this.pongTimer || !this.ws) return; // not connected yet, or a ping is already out
    var ws: WebSocket = this.ws;
    this.pongTimer = setTimeout(() => {
      this.pongTimer = undefined;
      if (this.ws !== ws) return;
      console.warn("No pong from Home Assistant, reconnecting");
      // A dead socket may take minutes to fire onclose: stop listening to it and move on.
      ws.onclose = ws.onmessage = ws.onerror = null;
      try { ws.close(); } catch (e) { /* already closed */ }
      this.closedSocket(ws, true);
    }, PONG_TIMEOUT);
    var done = () => {
      clearTimeout(this.pongTimer);
      this.pongTimer = undefined;
    };
    this.send({ type: "ping" }).then(done, done);
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.pingTimer = setInterval(() => this.checkAlive(), PING_INTERVAL);
  }

  private stopHeartbeat() {
    clearInterval(this.pingTimer);
    clearTimeout(this.pongTimer);
    this.pingTimer = undefined;
    this.pongTimer = undefined;
  }

  /** Sends a command; the promise settles with Home Assistant's result. */
  send<C extends HassCommand>(cmd: C): Promise<CommandResults[C["type"]]> {
    return this.request(cmd).result;
  }

  /** Like send(), but also returns the message id (subscription events carry it). */
  private request<C extends HassCommand>(cmd: C): { id: number; result: Promise<CommandResults[C["type"]]> } {
    var id = this.msgId++;
    var ws = this.ws;
    var result = new Promise<CommandResults[C["type"]]>((resolve, reject) => {
      if (!ws || ws.readyState !== 1) {
        reject(new Error(t("err.notConnected")));
        return;
      }
      // handle() resolves with the result of this command, which has the type CommandResults gives.
      this.pending.set(id, { resolve: resolve as (result: unknown) => void, reject });
      ws.send(JSON.stringify(Object.assign({ id: id }, cmd)));
    });
    return { id: id, result: result };
  }

  callService(domain: string, service: string, entityId?: string | null, data?: ServiceData): Promise<unknown> {
    var cmd: HassCommand = { type: "call_service", domain, service, service_data: data || {} };
    // Without an entity (e.g. an action widget whose data holds entity_id) no target is sent.
    if (entityId) cmd.target = { entity_id: entityId };
    return this.send(cmd);
  }

  private rejectAll() {
    this.pending.forEach((p) => p.reject(new Error(t("err.closed"))));
    this.pending.clear();
  }

  private handle(msg: IncomingMessage) {
    switch (msg.type) {
      case "auth_required":
        if (this.ws) this.ws.send(JSON.stringify({ type: "auth", access_token: this.token }));
        break;

      case "auth_invalid":
        this.close();
        this.onAuthInvalid(msg.message || t("err.invalidToken"));
        break;

      case "auth_ok": {
        this.onStatus("ok", t("status.connectedVersion", msg.ha_version));
        // Subscribe before fetching the states, so no change between the two is lost. HA answers
        // in order: events that arrive before the state list are already contained in it.
        var stateSub = this.request({ type: "subscribe_events", event_type: "state_changed" });
        stateSub.result.catch((e) => console.error(e));
        this.stateSubId = stateSub.id;
        this.send({ type: "get_states" })
          .then((list) => {
            // Subscription ids belong to one connection: start every subscription again.
            this.authed = true;
            this.startHeartbeat();
            this.subs.forEach((sub) => this.startSub(sub));
            this.onReady(list);
          })
          .catch((e) => console.error(e));
        break;
      }

      case "pong":
      case "result": {
        var p = this.pending.get(msg.id);
        if (!p) break;
        this.pending.delete(msg.id);
        if (msg.type === "pong" || msg.success) p.resolve(msg.type === "pong" ? undefined : msg.result);
        else p.reject(new Error((msg.error && msg.error.message) || t("err.unknown")));
        break;
      }

      case "event": {
        for (var i = 0; i < this.subs.length; i++) {
          var sub = this.subs[i];
          if (sub && sub.id === msg.id && sub.conn === this) {
            sub.onEvent(msg.event);
            return;
          }
        }
        if (msg.id === this.stateSubId && msg.event) {
          var d = (msg.event as StateChangedEvent).data;
          if (d) this.onStateChanged(d.entity_id, d.new_state);
        }
        break;
      }
    }
  }
}
