// The settings panel, which is also the login screen before the first connection: Home Assistant
// URL and token for this device, and the theme picker.
import { $, el, show, clear } from "./dom.ts";
import { t, hasKey } from "./i18n.ts";
import { checkUrl } from "./ha.ts";
import { storage, LS_URL, LS_TOKEN, LS_THEME } from "./storage.ts";
import type { ThemeController } from "./theme.ts";

export interface SettingsOptions {
  /** The dashboard's own theme, shown as "Dashboard default". */
  defaultTheme: string;
  /** The page has a token built in (HA_TOKEN at build time). */
  hasBuiltinToken: boolean;
  theme: ThemeController;
  /** The URL in use: saved on this device, else built in. */
  currentUrl(): string;
  /** Connected with states loaded: the panel can be closed back to the dashboard. */
  isReady(): boolean;
  /** The user saved a URL (and maybe a token) and wants to connect. */
  onConnect(url: string): void;
  /** The token saved on this device was removed. */
  onForget(): void;
  onClose(): void;
}

export interface SettingsPanel {
  /** Shows the panel, with an optional error or explanation. */
  open(message?: string): void;
  isOpen(): boolean;
  /** Replaces the error text without reopening (keeps what the user is typing). */
  setError(message: string): void;
}

export function createSettingsPanel(opts: SettingsOptions): SettingsPanel {
  var panel = $("login");
  var urlInput = $<HTMLInputElement>("urlInput");
  var tokenInput = $<HTMLInputElement>("tokenInput");
  var themeSelect = $<HTMLSelectElement>("themeSelect");
  var errorText = $("loginErr");

  function themeLabel(name: string): string {
    var key = "theme." + name;
    return hasKey(key) ? t(key) : name;
  }

  function fillThemeSelect() {
    clear(themeSelect);
    var options: [string, string][] = [
      ["", t("theme.default", themeLabel(opts.defaultTheme))],
      ["auto", themeLabel("auto")],
      ["sun", themeLabel("sun")],
    ];
    opts.theme.names().forEach(function (n) { options.push([n, themeLabel(n)]); });
    options.forEach(function (o) {
      var opt = el("option", null, o[1]);
      opt.value = o[0];
      themeSelect.appendChild(opt);
    });
    themeSelect.value = storage.get(LS_THEME) || "";
  }

  function open(message?: string) {
    var ready = opts.isReady();
    var savedToken = storage.get(LS_TOKEN);
    show(panel, true);
    show($("dashboard"), false);
    show($("tabs"), false);
    urlInput.value = opts.currentUrl();
    tokenInput.value = savedToken || "";
    show($("embeddedNote"), opts.hasBuiltinToken && !savedToken);
    show($("forgetBtn"), !!savedToken);
    show($("closeBtn"), ready);
    $("loginTitle").textContent = ready ? t("settings.title") : t("login.title");
    errorText.textContent = message || "";
    fillThemeSelect();
  }

  function connectFromForm() {
    var url = urlInput.value.trim();
    var token = tokenInput.value.trim();
    if (!url || (!token && !opts.hasBuiltinToken)) {
      errorText.textContent = t("login.missing");
      return;
    }
    var urlError = checkUrl(url);
    if (urlError) {
      errorText.textContent = urlError;
      return;
    }
    storage.set(LS_URL, url);
    if (token) storage.set(LS_TOKEN, token);
    opts.onConnect(url);
  }

  $("connectBtn").onclick = connectFromForm;
  tokenInput.onkeydown = function (e: KeyboardEvent) { if (e.keyCode === 13) connectFromForm(); };
  $("forgetBtn").onclick = function () {
    storage.remove(LS_TOKEN);
    tokenInput.value = "";
    opts.onForget();
  };
  $("closeBtn").onclick = function () { opts.onClose(); };
  themeSelect.onchange = function () {
    var v = themeSelect.value;
    if (v) storage.set(LS_THEME, v);
    else storage.remove(LS_THEME);
    opts.theme.setMode(v || null);
  };

  return {
    open: open,
    isOpen: function () { return !/(^|\s)hidden(\s|$)/.test(panel.className); },
    setError: function (message) { errorText.textContent = message; },
  };
}
