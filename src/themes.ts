// Themes are sets of CSS variables. Pure data: the build (build/dashboard-html.ts, build/normalize.ts)
// imports this to validate <theme> elements and theme names.
//
// The dark theme's values live in :root in style.css (PostCSS turns them into static fallbacks
// for browsers without CSS variables, e.g. old Android WebViews, which therefore always show the
// dark theme). Other themes override variables inline on <html> at runtime (src/theme.ts).

// Every variable a theme may set (without the leading "--"). Keep in sync with :root in style.css.
export const THEME_VARS = [
  "bg", "bg-glow", "card", "card-border", "shadow", "radius", "icon-size", "badge-size",
  "text", "muted", "faint",
  "control", "control-active", "track", "badge",
  "accent", "accent-soft",
  "light", "light-soft", "heat", "heat-soft", "cover", "cover-soft",
  "media", "media-soft", "alert", "alert-soft",
  "ok", "err", "warn",
] as const;

export type ThemeVar = (typeof THEME_VARS)[number];
export type ThemeVars = Partial<Record<ThemeVar, string>>;
export type BuiltinThemeName = "dark" | "light" | "black";

export function isThemeVar(name: string): name is ThemeVar {
  return (THEME_VARS as readonly string[]).indexOf(name) !== -1;
}

export var BUILTIN_THEMES: Record<BuiltinThemeName, ThemeVars> = {
  // Values are in style.css :root.
  dark: {},

  light: {
    bg: "#eef1f5",
    "bg-glow": "rgba(47, 124, 246, .10)",
    card: "#ffffff",
    "card-border": "rgba(16, 24, 40, .06)",
    shadow: "0 1px 2px rgba(16, 24, 40, .06), 0 4px 14px rgba(16, 24, 40, .06)",
    text: "#1b2330",
    muted: "#667085",
    faint: "#98a2b3",
    control: "#eef1f5",
    "control-active": "#dfe4eb",
    track: "#cdd4de",
    badge: "rgba(16, 24, 40, .05)",
    accent: "#2f7cf6",
    "accent-soft": "rgba(47, 124, 246, .12)",
    light: "#d99a00",
    "light-soft": "rgba(255, 184, 0, .18)",
    heat: "#ee6a1f",
    "heat-soft": "rgba(238, 106, 31, .14)",
    cover: "#7c4dff",
    "cover-soft": "rgba(124, 77, 255, .12)",
    media: "#0a9e86",
    "media-soft": "rgba(10, 158, 134, .12)",
    alert: "#e5484d",
    "alert-soft": "rgba(229, 72, 77, .12)",
    ok: "#22a55a",
    err: "#e5484d",
    warn: "#d99a00",
  },

  // Pure black for OLED wall tablets: no glow, no shadows.
  black: {
    bg: "#000000",
    "bg-glow": "rgba(0, 0, 0, 0)",
    card: "#0d0e10",
    "card-border": "rgba(255, 255, 255, .07)",
    shadow: "none",
    control: "#1a1c20",
    "control-active": "#25282d",
    track: "#2c3036",
    badge: "rgba(255, 255, 255, .07)",
  },
};

// Pseudo themes that pick a light or dark theme at runtime.
export const THEME_MODES = ["auto", "sun"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export function isThemeMode(name: string): name is ThemeMode {
  return (THEME_MODES as readonly string[]).indexOf(name) !== -1;
}

export function isBuiltinTheme(name: string): name is BuiltinThemeName {
  return Object.prototype.hasOwnProperty.call(BUILTIN_THEMES, name);
}
