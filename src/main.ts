// Entry point: holds the app state (connection, entity states, mounted widgets) and wires the
// parts together. The dashboard itself was compiled from dashboard.html at build time
// (build/vite-plugin-dashboard.ts).
import "./style.css";
import dashboard from "virtual:dashboard";
import { HAConnection, checkUrl, type StatusKind, type Subscription } from "./ha.ts";
import { $, el, show, clear, each } from "./dom.ts";
import { setLanguage, t, translateDocument } from "./i18n.ts";
import { setTimeFormat } from "./format.ts";
import { createWidget, watches, type Widget, type WidgetContext } from "./widgets/index.ts";
import { createBrowserView } from "./views/browser.ts";
import { layoutGrid } from "./layout.ts";
import { setIcon } from "./icons.ts";
import { UI_ICONS } from "./icon-defaults.ts";
import { createTheme } from "./theme.ts";
import { createSettingsPanel } from "./settings.ts";
import { renderTabs, viewForHash } from "./navigation.ts";
import { storage, LS_URL, LS_TOKEN, LS_THEME } from "./storage.ts";
import type { HassEntity, ViewConfig } from "./types.ts";

var config = dashboard.config;

var states = new Map<string, HassEntity>(); // entity_id -> state object
var mounted: Widget[] = [];                  // widgets of the current view
var conn: HAConnection | null = null;
var ready = false;                           // initial states received
// Subscriptions shared by all connections (see HAConnection.subscribe).
var subscriptions: Subscription[] = [];
// For the back button: the view shown before the current one (see navigation.ts backTarget).
var previousPath: string | null = null;
var lastRendered: ViewConfig | null = null;

// A URL or token saved on this device overrides the one built into the page.
function currentUrl() { return storage.get(LS_URL) || dashboard.server || ""; }
function currentToken() { return storage.get(LS_TOKEN) || dashboard.token || ""; }

// ---------- Setup ----------

setLanguage(config.language);
setTimeFormat(config.timeFormat);
var theme = createTheme(config, function (id) { return states.get(id); }, storage.get(LS_THEME));
translateDocument();
document.title = config.title;
setIcon($("settingsBtn"), "mdi:" + UI_ICONS.settings);

var settings = createSettingsPanel({
  defaultTheme: config.theme,
  hasBuiltinToken: !!dashboard.token,
  theme: theme,
  currentUrl: currentUrl,
  isReady: function () { return ready; },
  onConnect: function (url) { connect(url, currentToken()); },
  onForget: forgetToken,
  onClose: showDashboard,
});

// API handed to widgets.
var ctx: WidgetContext = {
  // Returns unsubscribe(). Widgets are only created after the first connection.
  subscribe(cmd, onEvent, onError) {
    return conn ? conn.subscribe(cmd, onEvent, onError) : function () {};
  },
  getState(id) { return states.get(id); },
  allStates() { return states; },
  layout(container) { layoutAll(container); },
  callService(domain, service, entityId, data) {
    if (!conn) return;
    conn.callService(domain, service, entityId, data).catch(function (e: Error) {
      console.error(e);
      setStatus("err", t("status.serviceFailed", e.message));
      setTimeout(function () {
        if (conn && conn.isReady()) setStatus("ok", t("status.connected"));
      }, 4000);
    });
  },
};

// ---------- Connection ----------

// The corner dot always shows the state; the banner only when something is wrong.
// detail: a longer explanation, shown in the settings panel (tap the banner to open it).
// failures: attempts in a row that never connected (see HAConnection).
function setStatus(kind: StatusKind, text: string, detail?: string, failures?: number) {
  $("dot").className = "dot " + kind;
  $("dot").title = text;
  var banner = $("banner");
  banner.textContent = text;
  banner.className = kind === "ok" || kind === "" ? "hidden" : kind + (detail ? " has-detail" : "");
  if (detail) banner.appendChild(el("span", "banner-more", t("banner.details")));
  var message = detail ? text + "\n\n" + detail : "";
  banner.onclick = detail ? function () { settings.open(message); } : null;
  if (!detail || ready) return;
  // Never connected yet: the page is empty anyway, so show why. Open the settings only on the
  // first failure, so retries do not reset what the user is typing; later just update the text.
  if (settings.isOpen()) settings.setError(message);
  else if (failures === 1) settings.open(message);
}

function connect(url: string, token: string) {
  settings.setError("");
  var urlError = checkUrl(url);
  if (urlError) {
    // A bad saved or built-in URL: show the settings with the reason instead of a blank page.
    setStatus("err", urlError);
    settings.open(urlError);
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
      theme.stateChanged(null); // "sun" mode needs sun.sun from the first state list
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
      settings.open(t("login.failed", message));
    },
  });
  conn.connect();
}

// The settings panel already removed the saved token.
function forgetToken() {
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
  settings.open();
}

// ---------- Views ----------

function currentView(): ViewConfig {
  return viewForHash(config.views, location.hash);
}

function showDashboard() {
  show($("login"), false);
  show($("dashboard"), true);
  renderTabs($("tabs"), config.views, currentView(), previousPath);
}

function unmount() {
  mounted.forEach(function (w) { if (w.destroy) w.destroy(); });
  mounted = [];
  clear($("content"));
}

function mount(w: Widget, parent: HTMLElement) {
  mounted.push(w);
  parent.appendChild(w.el);
}

function renderView() {
  if (!ready) return;
  unmount();
  var view = currentView();
  // Remember where a link was followed from, for the back button.
  if (lastRendered && lastRendered !== view) {
    previousPath = lastRendered.path;
    window.scrollTo(0, 0);
  }
  lastRendered = view;
  renderTabs($("tabs"), config.views, view, previousPath);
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

function layoutAll(container?: HTMLElement) {
  var view = currentView();
  each((container || $("content")).querySelectorAll<HTMLElement>(".grid"), function (grid) {
    layoutGrid(grid, view.columns || config.columns);
  });
}

// Forward a state change to widgets. changedId === null → update everything.
function notify(changedId: string | null) {
  theme.stateChanged(changedId);
  mounted.forEach(function (w) {
    if (changedId === null) w.update(null);
    else if (watches(w, changedId)) w.update(changedId);
  });
}

// ---------- Events and startup ----------

$("settingsBtn").onclick = function () { settings.open(); };
// Timers sleep while the screen is off: check the connection as soon as the page is visible again.
document.addEventListener("visibilitychange", function () {
  if (!document.hidden && conn) conn.checkAlive();
});
// iOS Safari only applies :active styles when a touch listener exists.
document.addEventListener("touchstart", function () {}, true);
window.onhashchange = renderView;

var resizeTimer: ReturnType<typeof setTimeout> | undefined;
window.onresize = function () {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(function () { layoutAll(); }, 100);
};

if (currentUrl() && currentToken()) {
  setStatus("wait", t("status.connecting"));
  connect(currentUrl(), currentToken());
} else {
  setStatus("", t("status.disconnected"));
  settings.open();
}
