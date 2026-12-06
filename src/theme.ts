// Runtime theme handling: resolves the theme mode (a theme name, "auto" or "sun") to a theme and
// applies its CSS variables inline on <html>. See themes.ts for the definitions.
import { BUILTIN_THEMES, THEME_VARS, isBuiltinTheme, isThemeMode, type ThemeVars } from "./themes.ts";
import type { DashboardConfig, HassEntity } from "./types.ts";

export interface ThemeController {
  /** Built-in and custom theme names, for the theme picker. */
  names(): string[];
  /** mode: a theme name, "auto", "sun", or null for the dashboard's default. */
  setMode(mode: string | null): void;
  /** Call on state changes (null: all states changed); only "sun" mode cares. */
  stateChanged(entityId: string | null): void;
}

/** Applies the dashboard's theme now and returns the controller for later changes. */
export function createTheme(
  config: DashboardConfig,
  getState: (entityId: string) => HassEntity | undefined,
  deviceMode: string | null,
): ThemeController {
  var root = document.documentElement;
  var applied: string | null = null;
  var mode = config.theme;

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

  var controller: ThemeController = {
    names: function () {
      return Object.keys(BUILTIN_THEMES).concat(Object.keys(config.themes));
    },
    setMode: function (newMode) {
      mode = newMode && (exists(newMode) || isThemeMode(newMode)) ? newMode : config.theme;
      apply(resolve());
    },
    stateChanged: function (entityId) {
      if (mode === "sun" && (entityId === null || entityId === "sun.sun")) apply(resolve());
    },
  };

  if (window.matchMedia) {
    var lightQuery = window.matchMedia("(prefers-color-scheme: light)");
    // addListener: the old API, which is the one iOS < 14 has.
    if (lightQuery.addListener) lightQuery.addListener(function () { if (mode === "auto") apply(resolve()); });
  }
  controller.setMode(deviceMode);
  return controller;
}
