// Runtime theme handling: resolves the theme mode (a theme name, "auto" or "sun") to a theme and
// applies its CSS variables inline on <html>. See themes.js for the definitions.
import { BUILTIN_THEMES, THEME_VARS, THEME_MODES, isBuiltinTheme } from "./themes.js";

var root = document.documentElement;
var applied = null;
var config = null;
var getState = null;
var mode = null;

export function themeNames() {
  return Object.keys(BUILTIN_THEMES).concat(Object.keys(config.themes));
}

function exists(name) {
  return isBuiltinTheme(name) || Object.prototype.hasOwnProperty.call(config.themes, name);
}

function prefersLight() {
  // matchMedia/prefers-color-scheme exist from iOS 13 / Chrome 76; older devices count as dark.
  return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches);
}

function resolve() {
  if (mode === "auto") return prefersLight() ? config.lightTheme : config.darkTheme;
  if (mode === "sun") {
    var sun = getState("sun.sun");
    return sun && sun.state === "above_horizon" ? config.lightTheme : config.darkTheme;
  }
  return mode;
}

function apply(name) {
  if (name === applied) return;
  applied = name;
  var custom = config.themes[name];
  var base = custom ? custom.base : name;
  var vars = {};
  var k;
  for (k in BUILTIN_THEMES[base]) vars[k] = BUILTIN_THEMES[base][k];
  if (custom) for (k in custom.vars) vars[k] = custom.vars[k];

  THEME_VARS.forEach(function (v) { root.style.removeProperty("--" + v); });
  for (k in vars) root.style.setProperty("--" + k, vars[k]);
  // Classes for the few rules that differ by base (e.g. form control colour scheme).
  root.className = "theme-" + base + (custom ? " theme-" + name : "");
}

/** mode: a theme name, "auto", "sun", or null for the dashboard's default. */
export function setThemeMode(newMode) {
  mode = newMode && (exists(newMode) || THEME_MODES.indexOf(newMode) !== -1) ? newMode : config.theme;
  apply(resolve());
}

export function initTheme(cfg, stateGetter, deviceMode) {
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
export function themeStateChanged(entityId) {
  if (mode === "sun" && (entityId === null || entityId === "sun.sun")) apply(resolve());
}
