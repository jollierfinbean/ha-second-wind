import "./style.css";
import dashboard from "virtual:dashboard";
import { HAConnection, wsUrlFrom } from "./ha.js";
import { $, el, show, clear } from "./dom.js";
import { setLanguage, t, translateDocument } from "./i18n.js";
import { createWidget } from "./widgets.js";
import { createBrowserView } from "./views/browser.js";
import { layoutGrid } from "./layout.js";
import { setIcon } from "./icons.js";
import { UI_ICONS } from "./icon-defaults.js";
import { initTheme, setThemeMode, themeNames, themeStateChanged } from "./theme.js";

// Compiled from dashboard.html at build time (vite-plugin-dashboard.js).
var config = dashboard.config;
var LS_URL = "ha_url";
var LS_TOKEN = "ha_token";
var LS_THEME = "ha_theme";

var states = new Map(); // entity_id -> state object
var mounted = [];       // widgets of the current view
var conn = null;
var ready = false;      // initial states received

// localStorage can throw (old Safari in private mode).
var storage = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  remove(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};

// A token saved on this device overrides the one built into the page.
function currentUrl() { return storage.get(LS_URL) || dashboard.server || ""; }
function currentToken() { return storage.get(LS_TOKEN) || dashboard.token || ""; }

// Subscriptions shared by all connections (see HAConnection.subscribe).
var subscriptions = [];

// API handed to widgets.
var ctx = {
  // Returns unsubscribe(). Widgets are only created after the first connection.
  subscribe(msg, onEvent, onError) {
    return conn ? conn.subscribe(msg, onEvent, onError) : function () {};
  },
  getState(id) { return states.get(id); },
  allStates() { return states; },
  layout(container) { layoutAll(container); },
  callService(domain, service, entityId, data) {
    if (!conn) return;
    conn.callService(domain, service, entityId, data).catch(function (e) {
      console.error(e);
      setStatus("err", t("status.serviceFailed", e.message));
      setTimeout(function () {
        if (conn && conn.ws && conn.ws.readyState === 1) setStatus("ok", t("status.connected"));
      }, 4000);
    });
  },
};

// ---------- Connection ----------

// The corner dot always shows the state; the banner only when something is wrong.
// detail: a longer explanation, shown in the settings panel (tap the banner to open it).
// failures: attempts in a row that never connected (see HAConnection).
function setStatus(kind, text, detail, failures) {
  $("dot").className = "dot " + kind;
  $("dot").title = text;
  var banner = $("banner");
  banner.textContent = text;
  banner.className = kind === "ok" || kind === "" ? "hidden" : kind + (detail ? " has-detail" : "");
  if (detail) banner.appendChild(el("span", "banner-more", t("banner.details")));
  var message = detail ? text + "\n\n" + detail : "";
  banner.onclick = detail ? function () { showSettings(message); } : null;
  if (!detail || ready) return;
  // Never connected yet: the page is empty anyway, so show why. Open the settings only on the
  // first failure, so retries do not reset what the user is typing; later just update the text.
  if (isShown($("login"))) $("loginErr").textContent = message;
  else if (failures === 1) showSettings(message);
}

function isShown(node) {
  return !/(^|\s)hidden(\s|$)/.test(node.className);
}

function connect(url, token) {
  $("loginErr").textContent = "";
  var urlError = checkUrl(url);
  if (urlError) {
    // A bad saved or built-in URL: show the settings with the reason instead of a blank page.
    setStatus("err", urlError);
    showSettings(urlError);
    return;
  }
  if (conn) conn.close();
  conn = new HAConnection({
    url,
    token,
    subs: subscriptions,
    onStatus: setStatus,
    onReady(list) {
      states.clear();
      list.forEach(function (s) { states.set(s.entity_id, s); });
      ready = true;
      themeStateChanged(null); // "sun" mode needs sun.sun from the first state list
      showDashboard();
      if (!mounted.length) renderView();
      else notify(null);
    },
    onStateChanged(entityId, newState) {
      if (newState) states.set(entityId, newState);
      else states.delete(entityId);
      notify(entityId);
    },
    onAuthInvalid(message) {
      // Only drop a token saved on this device; a built-in token stays (the build has to change).
      if (storage.get(LS_TOKEN) === token) storage.remove(LS_TOKEN);
      setStatus("err", t("status.authFailed"));
      showSettings(t("login.failed", message));
    },
  });
  conn.connect();
}

// Returns an error message for a URL that cannot be connected to, else null.
function checkUrl(url) {
  // Browsers refuse ws:// from an https page (mixed content), with an unhelpful error.
  if (location.protocol === "https:" && /^(http|ws):/i.test(url)) return t("err.mixedContent");
  try {
    wsUrlFrom(url);
    return null;
  } catch (e) {
    return t("err.invalidUrl", e.message);
  }
}

function connectFromForm() {
  var url = $("urlInput").value.trim();
  var token = $("tokenInput").value.trim();
  if (!url || (!token && !dashboard.token)) {
    $("loginErr").textContent = t("login.missing");
    return;
  }
  var urlError = checkUrl(url);
  if (urlError) {
    $("loginErr").textContent = urlError;
    return;
  }
  storage.set(LS_URL, url);
  if (token) storage.set(LS_TOKEN, token);
  connect(url, currentToken());
}

function forgetToken() {
  storage.remove(LS_TOKEN);
  $("tokenInput").value = "";
  if (dashboard.token) {
    connect(currentUrl(), dashboard.token);
    return;
  }
  if (conn) conn.close();
  conn = null;
  ready = false;
  states.clear();
  unmount();
  setStatus("", t("status.disconnected"));
  showSettings();
}

// ---------- Screens ----------

function showSettings(err) {
  show($("login"), true);
  show($("dashboard"), false);
  show($("tabs"), false);
  $("urlInput").value = currentUrl();
  $("tokenInput").value = storage.get(LS_TOKEN) || "";
  show($("embeddedNote"), !!dashboard.token && !storage.get(LS_TOKEN));
  show($("forgetBtn"), !!storage.get(LS_TOKEN));
  show($("closeBtn"), ready);
  $("loginTitle").textContent = ready ? t("settings.title") : t("login.title");
  $("loginErr").textContent = err || "";
  fillThemeSelect();
}

// ---------- Theme picker (per device) ----------

function themeLabel(name) {
  var key = "theme." + name;
  var label = t(key);
  return label === key ? name : label;
}

function fillThemeSelect() {
  var sel = $("themeSelect");
  clear(sel);
  var options = [["", t("theme.default", themeLabel(config.theme))], ["auto", themeLabel("auto")], ["sun", themeLabel("sun")]];
  themeNames().forEach(function (n) { options.push([n, themeLabel(n)]); });
  options.forEach(function (o) {
    var opt = el("option", null, o[1]);
    opt.value = o[0];
    sel.appendChild(opt);
  });
  sel.value = storage.get(LS_THEME) || "";
}

function onThemeChange() {
  var v = $("themeSelect").value;
  if (v) storage.set(LS_THEME, v);
  else storage.remove(LS_THEME);
  setThemeMode(v || null);
}

function showDashboard() {
  show($("login"), false);
  show($("dashboard"), true);
  renderTabs();
}

// ---------- Views ----------

function currentView() {
  var hash = location.hash.replace(/^#/, "");
  try {
    hash = decodeURIComponent(hash);
  } catch (e) {
    /* malformed %-escape: use the raw hash */
  }
  for (var i = 0; i < config.views.length; i++) {
    if (config.views[i].path === hash) return config.views[i];
  }
  return config.views[0];
}

function viewByPath(path) {
  for (var i = 0; i < config.views.length; i++) {
    if (config.views[i].path === path) return config.views[i];
  }
  return null;
}

// Where a subview's back button goes: back="…", else the view we came from if it links here,
// else the first view that links here, else the first tab.
var previousPath = null;

function backTarget(view) {
  if (view.back) return viewByPath(view.back);
  var links = view.backlinks || [];
  if (previousPath && links.indexOf(previousPath) !== -1) return viewByPath(previousPath);
  if (links.length) return viewByPath(links[0]);
  return tabViews()[0];
}

function tabViews() {
  return config.views.filter(function (v) { return !v.subview; });
}

// Tabs for normal views; a subview shows a back bar instead, as in Home Assistant.
function renderTabs() {
  var tabs = $("tabs");
  clear(tabs);
  var active = currentView();
  if (active.subview) {
    var target = backTarget(active);
    var back = el("a", "tab back");
    var icon = el("span", "icon");
    setIcon(icon, "mdi:" + UI_ICONS.back);
    back.appendChild(icon);
    back.appendChild(document.createTextNode(target.title));
    back.href = "#" + encodeURIComponent(target.path);
    back.title = t("nav.back");
    tabs.appendChild(back);
    tabs.appendChild(el("span", "subview-title", active.title));
    tabs.className = "subview-bar";
    show(tabs, true);
    return;
  }
  tabs.className = "";
  var list = tabViews();
  show(tabs, list.length > 1);
  list.forEach(function (v) {
    var a = el("a", v === active ? "tab active" : "tab");
    if (v.icon) {
      var icon = el("span", "icon");
      setIcon(icon, v.icon);
      a.appendChild(icon);
    }
    a.appendChild(document.createTextNode(v.title));
    a.href = "#" + encodeURIComponent(v.path);
    tabs.appendChild(a);
  });
}

function unmount() {
  mounted.forEach(function (w) { if (w.destroy) w.destroy(); });
  mounted = [];
  clear($("content"));
}

function mount(w, parent) {
  mounted.push(w);
  parent.appendChild(w.el);
}

function renderView() {
  if (!ready) return;
  unmount();
  var view = currentView();
  // Remember where a link was followed from, for the back button (see backTarget).
  if (lastRendered && lastRendered !== view) {
    previousPath = lastRendered.path;
    window.scrollTo(0, 0);
  }
  lastRendered = view;
  renderTabs();
  document.title = config.views.length > 1 ? view.title + " – " + config.title : config.title;
  var content = $("content");

  if (view.type === "auto") {
    var browser = createBrowserView(view, ctx);
    mount(browser, content);
    browser.update(null);
    return;
  }

  if (!view.widgets.length) {
    content.appendChild(el("div", "empty", t("view.empty")));
    return;
  }
  var grid = el("div", "grid");
  view.widgets.forEach(function (cfg) {
    mount(createWidget(cfg, ctx), grid);
  });
  content.appendChild(grid);
  layoutAll(content);
}

var lastRendered = null;

function layoutAll(container) {
  var view = currentView();
  var grids = (container || $("content")).querySelectorAll(".grid");
  for (var i = 0; i < grids.length; i++) layoutGrid(grids[i], view.columns || config.columns);
}

// Forward a state change to widgets. changedId === null → update everything.
function notify(changedId) {
  themeStateChanged(changedId);
  mounted.forEach(function (w) {
    if (changedId === null) w.update(null);
    else if (w.entities === "*" || w.entities.indexOf(changedId) !== -1) w.update(changedId);
  });
}

// ---------- Startup ----------

setLanguage(config.language);
initTheme(config, function (id) { return states.get(id); }, storage.get(LS_THEME));
translateDocument();
document.title = config.title;
setIcon($("settingsBtn"), "mdi:" + UI_ICONS.settings);

$("connectBtn").onclick = connectFromForm;
$("tokenInput").onkeydown = function (e) { if (e.keyCode === 13) connectFromForm(); };
$("forgetBtn").onclick = forgetToken;
$("settingsBtn").onclick = function () { showSettings(); };
$("closeBtn").onclick = showDashboard;
$("themeSelect").onchange = onThemeChange;
// Timers sleep while the screen is off: check the connection as soon as the page is visible again.
document.addEventListener("visibilitychange", function () {
  if (!document.hidden && conn) conn.checkAlive();
});
// iOS Safari only applies :active styles when a touch listener exists.
document.addEventListener("touchstart", function () {}, true);
window.onhashchange = renderView;

var resizeTimer;
window.onresize = function () {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(function () { layoutAll(); }, 100);
};

if (currentUrl() && currentToken()) {
  setStatus("wait", t("status.connecting"));
  connect(currentUrl(), currentToken());
} else {
  setStatus("", t("status.disconnected"));
  showSettings();
}
