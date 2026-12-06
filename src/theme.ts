// Runtime theme handling: resolves the theme mode (a theme name, "auto" or "sun") to a theme and
// applies its CSS variables inline on <html>. See themes.js for the definitions.
import { BUILTIN_THEMES, THEME_VARS, isBuiltinTheme, isThemeMode, type ThemeVars } from "./themes.ts";
import type { DashboardConfig, HassEntity } from "./types.ts";

type StateGetter = (entityId: string) => HassEntity | undefined;

var root = document.documentElement;
var applied: string | null = null;
// Set by initTheme(), which main.ts calls before anything else here.
var config: DashboardConfig;
var getState: StateGetter;
var mode = "";

export function themeNames(): string[] {
  return Object.keys(BUILTIN_THEMES).concat(Object.keys(config.themes));
}

function exists(name: string): boolean {
  return isBuiltinTheme(name) || Object.prototype.hasOwnProperty.call(config.themes, name);
}

function prefersLight(): boolean {
  // matchMedia/prefers-color-scheme exist from iOS 13 / Chrome 76; older devices count as dark.
  return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches);
}

function resolve(): string {
  if (mode === "auto") return prefersLight() ? config.lightTheme : config.darkTheme;
  if (mode === "sun") {
    var sun = getState("sun.sun");
    return sun && sun.state === "above_horizon" ? config.lightTheme : config.darkTheme;
  }
  return mode;
}

function apply(name: string) {
  if (name === applied) return;
  applied = name;
  var custom = Object.prototype.hasOwnProperty.call(config.themes, name) ? config.themes[name] : null;
  var base = custom ? custom.base : isBuiltinTheme(name) ? name : "dark";
  var vars: ThemeVars = {};
  var k: keyof ThemeVars;
  var builtin = BUILTIN_THEMES[base];
  for (k in builtin) vars[k] = builtin[k];
  if (custom) for (k in custom.vars) vars[k] = custom.vars[k];

  THEME_VARS.forEach(function (v) { root.style.removeProperty("--" + v); });
  for (k in vars) root.style.setProperty("--" + k, vars[k] || "");
  // Classes for the few rules that differ by base (e.g. form control colour scheme).
  root.className = "theme-" + base + (custom ? " theme-" + name : "");
}

/** mode: a theme name, "auto", "sun", or null for the dashboard's default. */
export function setThemeMode(newMode: string | null) {
  mode = newMode && (exists(newMode) || isThemeMode(newMode)) ? newMode : config.theme;
  apply(resolve());
}

export function initTheme(cfg: DashboardConfig, stateGetter: StateGetter, deviceMode: string | null) {
  config = cfg;
  getState = stateGetter;
  if (window.matchMedia) {
    var lightQuery = window.matchMedia("(prefers-color-scheme: light)");
    // addListener: the old API, which is the one iOS < 14 has.
    if (lightQuery.addListener) lightQuery.addListener(function () { if (mode === "auto") apply(resolve()); });
  }
  setThemeMode(deviceMode);
}

/** Call on state changes; only "sun" mode cares. */
export function themeStateChanged(entityId: string | null) {
  if (mode === "sun" && (entityId === null || entityId === "sun.sun")) apply(resolve());
}
