// Dashboard config normalization and validation.
// Runs at build time (vite-plugin-dashboard.ts) on the output of dashboard-html.ts, so mistakes fail
// the build with a clear message instead of showing up on a wall-mounted tablet.
// Pure code: no DOM, no i18n (errors are for the developer, in English).
import { WIDGET_TYPES, isWidgetType, isEntityType, widgetTypeFor } from "../src/widget-types.ts";
import { THEME_VARS, isThemeVar, isThemeMode, isBuiltinTheme, type ThemeVars } from "../src/themes.ts";
import type {
  CustomTheme, DashboardConfig, EntityItem, ForecastType, Language, RawNode, TimeFormat, ViewConfig, WidgetConfig,
} from "../src/types.ts";
import { parseCondition } from "./condition.ts";

export var MAX_SPAN = 12;
var LANGUAGES: readonly Language[] = ["en", "fi"];
var TIME_FORMATS: readonly TimeFormat[] = ["24h", "12h"];
var VIEW_TYPES: readonly ViewConfig["type"][] = ["widgets", "auto"];
// "auto" picks daily, else hourly, else twice daily from what the weather entity supports.
var FORECAST_TYPES: readonly ForecastType[] = ["auto", "daily", "hourly", "twice_daily"];

// Where each view and widget came from ("line 12"), for errors found after normalizing.
var whereOf = new WeakMap<object, string>();

function fail(where: string, msg: string): never {
  throw new Error(where + ": " + msg);
}

function isObject(v: unknown): v is RawNode {
  return v != null && typeof v === "object" && !Array.isArray(v);
}

function oneOf<T extends string>(list: readonly T[], v: unknown): v is T {
  return typeof v === "string" && (list as readonly string[]).indexOf(v) !== -1;
}

/** An attribute value as text. The parser only produces strings, numbers and booleans; anything
 * else (only possible in a hand-made config) is shown as JSON rather than "[object Object]". */
function str(v: unknown): string {
  return typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : JSON.stringify(v);
}

/** A text attribute: absent → undefined, anything else as a string. */
function text(v: unknown): string | undefined {
  return v == null ? undefined : str(v);
}

function span(v: unknown, where: string, field: string): number {
  if (v == null) return 1;
  var n = Number(v);
  if (!(n >= 1 && n <= MAX_SPAN) || Math.floor(n) !== n) fail(where, "'" + field + "' must be an integer 1–" + MAX_SPAN + ", got " + JSON.stringify(v));
  return n;
}

function entityId(v: unknown, where: string): string {
  if (typeof v !== "string" || !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(v)) fail(where, "invalid entity id " + JSON.stringify(v));
  return v;
}

function lineOr(v: unknown, fallback: string): string {
  return isObject(v) && v.__line ? "line " + v.__line : fallback;
}

function atLeastOne<T>(list: T[], where: string): [T, ...T[]] {
  var first = list[0];
  if (first === undefined) fail(where, "has no views or widgets");
  return [first, ...list.slice(1)];
}

export function normalize(raw: RawNode): DashboardConfig {
  if (!isObject(raw)) fail("dashboard", "must be an object");
  var rawViews = raw.views;
  if (!Array.isArray(rawViews) || !rawViews.length) fail("<dashboard>", "has no views or widgets");

  var language = raw.language || "en";
  if (!oneOf(LANGUAGES, language)) fail("<dashboard>", 'language must be one of ' + LANGUAGES.join(", ") + ', not "' + str(language) + '"');
  var timeFormat = raw["time-format"] || "24h";
  if (!oneOf(TIME_FORMATS, timeFormat)) fail("<dashboard>", 'time-format must be 24h or 12h, not "' + str(timeFormat) + '"');
  if (raw.server != null && !/^(https?|wss?):\/\/[^\s/]/i.test(str(raw.server))) {
    fail("<dashboard>", 'server must be a URL starting with https:// or http://, not "' + str(raw.server) + '"');
  }

  var themes = normalizeThemes(raw.themes || []);
  var themeExists = function (n: string) { return isBuiltinTheme(n) || Object.prototype.hasOwnProperty.call(themes, n); };
  var theme = text(raw.theme) || "dark";
  if (!themeExists(theme) && !isThemeMode(theme)) {
    fail("<dashboard>", 'unknown theme "' + theme + '". Use dark, light, black, auto, sun or a <theme name="…">');
  }
  var lightTheme = text(raw["light-theme"]) || "light";
  var darkTheme = text(raw["dark-theme"]) || "dark";
  if (!themeExists(lightTheme)) fail("<dashboard>", 'unknown light-theme "' + lightTheme + '"');
  if (!themeExists(darkTheme)) fail("<dashboard>", 'unknown dark-theme "' + darkTheme + '"');

  var paths: Record<string, true> = {}; // view paths seen so far

  return resolveLinks({
    title: raw.title ? str(raw.title) : "Home Assistant",
    language: language,
    timeFormat: timeFormat,
    theme: theme,
    lightTheme: lightTheme,
    darkTheme: darkTheme,
    themes: themes,
    server: raw.server ? str(raw.server) : null,
    columns: raw.columns != null ? span(raw.columns, "<dashboard>", "columns") : null,
    views: atLeastOne(rawViews.map(function (v: unknown, i: number): ViewConfig {
      var where = lineOr(v, "views[" + i + "]");
      if (!isObject(v)) fail(where, "must be an object");
      var type = v.type || "widgets";
      if (!oneOf(VIEW_TYPES, type)) fail(where, "unknown view type '" + str(type) + "' (use " + VIEW_TYPES.join(" or ") + ")");
      var domains = v.domains;
      if (domains != null && !(Array.isArray(domains) && domains.every(function (d) { return typeof d === "string"; }))) {
        fail(where, "'domains' must be a list");
      }
      if (domains != null && type !== "auto") fail(where, "'domains' only works with type=\"auto\"");
      if (type === "auto" && v.widgets) fail(where, "an 'auto' view cannot have widgets");
      var path = str(v.path != null ? v.path : i);
      // The URL #path picks the view, so a second view with the same path could never be opened.
      if (Object.prototype.hasOwnProperty.call(paths, path)) fail(where, 'view path "' + path + '" is already used by another view');
      paths[path] = true;
      var view: ViewConfig = {
        title: v.title ? str(v.title) : "View " + (i + 1),
        icon: v.icon ? str(v.icon) : "",
        path: path,
        type: type,
        columns: v.columns != null ? span(v.columns, where, "columns") : null,
        domains: domains || null,
        // A subview has no tab: it is opened from a <link> and shows a back button instead.
        subview: !!v.subview,
        back: v.back != null ? str(v.back) : null,
        backlinks: [], // filled by resolveLinks()
        widgets: type === "widgets" ? normalizeWidgets(v.widgets || [], where) : [],
      };
      whereOf.set(view, where);
      return view;
    }), "<dashboard>"),
  });
}

// Every <link to="…"> must point at a view; links get the target's title and icon by default.
// Each view also gets "backlinks": the paths of the views that link to it, which a subview's
// back button uses when it has no back="…".
function resolveLinks(cfg: DashboardConfig): DashboardConfig {
  var byPath: Record<string, ViewConfig> = {};
  cfg.views.forEach(function (v) { byPath[v.path] = v; });
  var known = function () {
    return cfg.views.map(function (v) { return v.path; }).join(", ");
  };
  cfg.views.forEach(function (v) {
    walkWidgets(v.widgets, function (w) {
      if (w.type !== "link" || w.href) return;
      var to = w.to || "";
      var target = Object.prototype.hasOwnProperty.call(byPath, to) ? byPath[to] : null;
      if (!target) fail(whereOf.get(w) || "<link>", '<link to="' + to + '">: no view has path "' + to + '". View paths: ' + known());
      if (w.name == null && !w.entity) w.name = target.title;
      if (w.icon == null) w.icon = target.icon;
      if (target.backlinks.indexOf(v.path) === -1 && target !== v) target.backlinks.push(v.path);
    });
  });
  cfg.views.forEach(function (v) {
    var where = whereOf.get(v) || "<view>";
    if (v.back != null && !Object.prototype.hasOwnProperty.call(byPath, v.back)) {
      fail(where, 'back="' + v.back + '": no view has that path. View paths: ' + known());
    }
    if (v.back != null && !v.subview) fail(where, 'back="…" only works on a subview');
  });
  if (cfg.views.every(function (v) { return v.subview; })) fail("<dashboard>", "at least one view must not be a subview");
  return cfg;
}

function walkWidgets(list: WidgetConfig[], fn: (w: WidgetConfig) => void) {
  list.forEach(function (w) {
    fn(w);
    if (w.type === "stack") walkWidgets(w.widgets, fn);
  });
}

// <theme name="ocean" base="dark" accent="#4fc3f7" …> → { ocean: { base: "dark", vars: {…} } }
function normalizeThemes(list: unknown): Record<string, CustomTheme> {
  var out: Record<string, CustomTheme> = {};
  if (!Array.isArray(list)) fail("<dashboard>", "themes must be a list");
  list.forEach(function (th: unknown) {
    var where = lineOr(th, "<theme>");
    if (!isObject(th)) fail(where, "must be an object");
    var name = th.name;
    if (typeof name !== "string" || !/^[a-z0-9_-]+$/.test(name)) fail(where, '<theme> needs a name of a-z, 0-9, "-" or "_"');
    if (isBuiltinTheme(name) || isThemeMode(name)) fail(where, 'theme name "' + name + '" is reserved');
    if (Object.prototype.hasOwnProperty.call(out, name)) fail(where, 'theme "' + name + '" is defined twice');
    var base = th.base || "dark";
    if (typeof base !== "string" || !isBuiltinTheme(base)) fail(where, 'base must be dark, light or black, not "' + str(base) + '"');
    var vars: ThemeVars = {};
    for (var k in th) {
      if (k === "name" || k === "base" || k === "__line") continue;
      if (!isThemeVar(k)) fail(where, '<theme> has no variable "' + k + '". Allowed: ' + THEME_VARS.join(", "));
      var v = str(th[k]);
      // Values end up in style.setProperty(); keep them to plain CSS value characters.
      if (!/^[#a-zA-Z0-9(),.%\s/+-]+$/.test(v)) fail(where, k + '="' + v + '" is not a valid CSS value');
      vars[k] = v;
    }
    out[name] = { base: base, vars: vars };
  });
  return out;
}

function normalizeWidgets(list: unknown, parentWhere: string): WidgetConfig[] {
  if (!Array.isArray(list)) fail(parentWhere, "'widgets' must be a list");
  return list.map(function (w: unknown, i: number) {
    return normalizeWidget(w, parentWhere + ".widgets[" + i + "]");
  });
}

function normalizeWidget(w: unknown, where: string): WidgetConfig {
  if (!isObject(w)) fail(where, "must be an object");
  // dashboard.html passes source line numbers along for better error messages.
  where = lineOr(w, where);

  var entity = w.entity != null ? entityId(w.entity, where) : undefined;
  var type = w.type || (entity ? widgetTypeFor(entity) : null);
  if (!type) fail(where, "needs a 'type' or an 'entity'");
  if (typeof type !== "string" || !isWidgetType(type)) fail(where, "unknown widget type '" + str(type) + "'. Known types: " + WIDGET_TYPES.join(", "));
  if (isEntityType(type) && !entity) fail(where, "'" + type + "' needs an 'entity'");

  // The attributes are allowlisted per tag and typed (numbers, booleans) by dashboard-html.ts,
  // which checks at compile time that each allowed attribute is a field of that type's
  // WidgetOptions. Copy them over, validate the values and add the derived fields below.
  var out: RawNode = {};
  for (var k in w) if (k !== "__line") out[k] = w[k];
  out.type = type;
  if (entity) out.entity = entity;
  if (w.if != null) {
    if (typeof w.if !== "string") fail(where, "'if' must be a condition, e.g. if=\"binary_sensor.door == on\"");
    var source = w.if;
    try {
      out.if = parseCondition(source);
    } catch (e) {
      fail(where, 'if="' + source + '": ' + (e as Error).message);
    }
  }
  var done = function (): WidgetConfig {
    var cfg = out as unknown as WidgetConfig;
    whereOf.set(cfg, where);
    return cfg;
  };

  if (type === "stack") {
    if (w.direction !== "row" && w.direction !== "column") fail(where, "'stack' needs direction: row or column");
    if (!Array.isArray(w.widgets) || !w.widgets.length) fail(where, "'stack' needs a non-empty 'widgets' list");
    var children = normalizeWidgets(w.widgets, where);
    out.widgets = children;
    // Default size from the children: a column is as tall as its children together,
    // a row as wide as its children together.
    var sumW = 0, sumH = 0, maxW = 1, maxH = 1;
    children.forEach(function (c) {
      if (c.type === "heading") fail(where, "a heading cannot be inside a stack");
      var cw = c.width || 1, ch = c.height || 1;
      sumW += cw; sumH += ch;
      maxW = Math.max(maxW, cw); maxH = Math.max(maxH, ch);
    });
    var row = w.direction === "row";
    out.width = w.width != null ? span(w.width, where, "width") : Math.min(row ? sumW : maxW, MAX_SPAN);
    out.height = w.height != null ? span(w.height, where, "height") : Math.min(row ? maxH : sumH, MAX_SPAN);
    return done();
  }

  out.width = span(w.width, where, "width");
  out.height = span(w.height, where, "height");
  var digits = w.digits;
  if (digits != null && !(typeof digits === "number" && digits >= 0 && digits <= 6 && Math.floor(digits) === digits)) {
    fail(where, "digits must be a whole number from 0 to 6");
  }
  var step = w.step;
  if (step != null && !(typeof step === "number" && step > 0)) fail(where, "step must be greater than 0");

  if (type === "forecast" || (type === "weather" && w.forecast != null)) {
    if (!entity || entity.split(".")[0] !== "weather") {
      fail(where, "a forecast needs a weather.* entity, not '" + entity + "'");
    }
    if (w.forecast != null && !oneOf(FORECAST_TYPES, w.forecast)) {
      fail(where, "forecast must be one of: " + FORECAST_TYPES.join(", "));
    }
    var count = w.count;
    if (count != null && (typeof count !== "number" || count !== Math.floor(count) || count < 1 || count > 48)) {
      fail(where, "count must be a whole number from 1 to 48");
    }
    // Default heights that leave room for the forecast row.
    if (w.height == null) out.height = type === "forecast" ? 2 : 3;
  } else if (w.count != null) {
    fail(where, "count is only for forecasts");
  }

  if (type === "entities") {
    var items = w.entities;
    if (!Array.isArray(items) || !items.length) fail(where, "'entities' needs a non-empty 'entities' list");
    out.entities = items.map(function (e: unknown, j: number): EntityItem {
      var ew = lineOr(e, where + ".entities[" + j + "]");
      if (!isObject(e)) fail(ew, "must be an object");
      var copy = {} as EntityItem;
      for (var key in e) if (key !== "__line") (copy as unknown as RawNode)[key] = e[key];
      copy.entity = entityId(e.entity, ew);
      return copy;
    });
  }
  if (type === "card") {
    if (typeof w.html !== "string" || !w.html.trim()) fail(where, "'card' needs 'html' content");
    var tpl = compileTemplate(w.html, where);
    out.html = tpl.html;
    out.bindings = tpl.entities;
  }
  if (type === "action" && !w.service) fail(where, "'action' needs a 'service'");
  if (type === "link") {
    if ((w.to == null) === (w.href == null)) fail(where, '<link> needs either to="view path" or href="https://…"');
    if (w.href != null && !/^(https?:\/\/|\/|#)/i.test(str(w.href))) fail(where, 'href must start with http://, https://, / or #');
    if (w.to != null) out.to = str(w.to);
  }
  if (w.service != null && !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(str(w.service))) fail(where, "'service' must look like domain.service");
  return done();
}

/**
 * Turn {{ sensor.x }} / {{ sensor.x.attribute }} in card HTML into <span data-bind="…"> placeholders
 * that the card widget fills at runtime (via textContent, so states are never parsed as HTML).
 */
function compileTemplate(html: string, where: string): { html: string; entities: string[] } {
  var entities: string[] = [];
  var out = html.replace(/\{\{\s*([^}]*?)\s*\}\}/g, function (_, expr: string) {
    var m = /^([a-z0-9_]+\.[a-z0-9_]+)(\.[a-z0-9_]+)?$/.exec(expr);
    var entity = m && m[1];
    if (!entity) fail(where, "invalid template {{ " + expr + " }}. Use {{ domain.entity }} or {{ domain.entity.attribute }}");
    if (entities.indexOf(entity) === -1) entities.push(entity);
    return '<span data-bind="' + expr + '"></span>';
  });
  return { html: out, entities: entities };
}

// Used when the app is built without a dashboard.html.
export function defaultConfig(): DashboardConfig {
  return normalize({ views: [{ title: "All", path: "all", type: "auto" }] });
}
