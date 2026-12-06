// Dashboard config normalization and validation.
// Runs at build time (vite-plugin-dashboard.js) on the output of dashboard-html.js, so mistakes fail
// the build with a clear message instead of showing up on a wall-mounted tablet.
// Pure code: no DOM, no i18n (errors are for the developer, in English).
import { WIDGET_TYPES, ENTITY_TYPES, widgetTypeFor } from "./widget-types.js";
import { THEME_VARS, THEME_MODES, isBuiltinTheme } from "./themes.js";

export var MAX_SPAN = 12;
var LANGUAGES = ["en", "fi"];
var VIEW_TYPES = ["widgets", "auto"];

function fail(where, msg) {
  throw new Error(where + ": " + msg);
}

function isObject(v) {
  return v != null && typeof v === "object" && !Array.isArray(v);
}

function span(v, where, field) {
  if (v == null) return 1;
  var n = Number(v);
  if (!(n >= 1 && n <= MAX_SPAN) || Math.floor(n) !== n) fail(where, "'" + field + "' must be an integer 1–" + MAX_SPAN + ", got " + JSON.stringify(v));
  return n;
}

function entityId(v, where) {
  if (typeof v !== "string" || !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(v)) fail(where, "invalid entity id " + JSON.stringify(v));
  return v;
}

export function normalize(raw) {
  if (!isObject(raw)) fail("dashboard", "must be an object");
  if (!Array.isArray(raw.views) || !raw.views.length) fail("<dashboard>", "has no views or widgets");

  var language = raw.language || "en";
  if (LANGUAGES.indexOf(language) === -1) fail("<dashboard>", 'language must be one of ' + LANGUAGES.join(", ") + ', not "' + language + '"');
  if (raw.server != null && !/^(https?|wss?):\/\/[^\s/]/i.test(String(raw.server))) {
    fail("<dashboard>", 'server must be a URL starting with https:// or http://, not "' + raw.server + '"');
  }

  var themes = normalizeThemes(raw.themes || []);
  var themeExists = function (n) { return isBuiltinTheme(n) || Object.prototype.hasOwnProperty.call(themes, n); };
  var theme = raw.theme || "dark";
  if (!themeExists(theme) && THEME_MODES.indexOf(theme) === -1) {
    fail("<dashboard>", 'unknown theme "' + theme + '". Use dark, light, black, auto, sun or a <theme name="…">');
  }
  var lightTheme = raw["light-theme"] || "light";
  var darkTheme = raw["dark-theme"] || "dark";
  if (!themeExists(lightTheme)) fail("<dashboard>", 'unknown light-theme "' + lightTheme + '"');
  if (!themeExists(darkTheme)) fail("<dashboard>", 'unknown dark-theme "' + darkTheme + '"');

  var paths = {}; // view paths seen so far

  return resolveLinks({
    title: raw.title ? String(raw.title) : "Home Assistant",
    language: language,
    theme: theme,
    lightTheme: lightTheme,
    darkTheme: darkTheme,
    themes: themes,
    server: raw.server ? String(raw.server) : null,
    columns: raw.columns != null ? span(raw.columns, "<dashboard>", "columns") : null,
    views: raw.views.map(function (v, i) {
      var where = v && v.__line ? "line " + v.__line : "views[" + i + "]";
      if (!isObject(v)) fail(where, "must be an object");
      var type = v.type || "widgets";
      if (VIEW_TYPES.indexOf(type) === -1) fail(where, "unknown view type '" + type + "' (use " + VIEW_TYPES.join(" or ") + ")");
      if (v.domains != null && !Array.isArray(v.domains)) fail(where, "'domains' must be a list");
      if (v.domains != null && type !== "auto") fail(where, "'domains' only works with type=\"auto\"");
      if (type === "auto" && v.widgets) fail(where, "an 'auto' view cannot have widgets");
      var path = String(v.path != null ? v.path : i);
      // The URL #path picks the view, so a second view with the same path could never be opened.
      if (Object.prototype.hasOwnProperty.call(paths, path)) fail(where, 'view path "' + path + '" is already used by another view');
      paths[path] = true;
      return {
        title: v.title ? String(v.title) : "View " + (i + 1),
        icon: v.icon ? String(v.icon) : "",
        path: path,
        type: type,
        columns: v.columns != null ? span(v.columns, where, "columns") : null,
        domains: v.domains || null,
        // A subview has no tab: it is opened from a <link> and shows a back button instead.
        subview: !!v.subview,
        back: v.back != null ? String(v.back) : null,
        widgets: type === "widgets" ? normalizeWidgets(v.widgets || [], where) : [],
        __where: where,
      };
    }),
  });
}

// Every <link to="…"> must point at a view; links get the target's title and icon by default.
// Each view also gets "backlinks": the paths of the views that link to it, which a subview's
// back button uses when it has no back="…".
function resolveLinks(cfg) {
  var byPath = {};
  cfg.views.forEach(function (v) { byPath[v.path] = v; v.backlinks = []; });
  var known = function () {
    return cfg.views.map(function (v) { return v.path; }).join(", ");
  };
  cfg.views.forEach(function (v) {
    walkWidgets(v.widgets, function (w) {
      if (w.type !== "link" || w.href) return;
      var target = byPath[w.to];
      if (!target) fail(w.__where, '<link to="' + w.to + '">: no view has path "' + w.to + '". View paths: ' + known());
      if (w.name == null && !w.entity) w.name = target.title;
      if (w.icon == null) w.icon = target.icon;
      if (target.backlinks.indexOf(v.path) === -1 && target !== v) target.backlinks.push(v.path);
    });
  });
  cfg.views.forEach(function (v) {
    if (v.back != null && !byPath[v.back]) fail(v.__where, 'back="' + v.back + '": no view has that path. View paths: ' + known());
    if (v.back != null && !v.subview) fail(v.__where, 'back="…" only works on a subview');
    delete v.__where;
  });
  if (cfg.views.every(function (v) { return v.subview; })) fail("<dashboard>", "at least one view must not be a subview");
  cfg.views.forEach(function (v) { walkWidgets(v.widgets, function (w) { delete w.__where; }); });
  return cfg;
}

function walkWidgets(list, fn) {
  list.forEach(function (w) {
    fn(w);
    if (w.widgets) walkWidgets(w.widgets, fn);
  });
}

// <theme name="ocean" base="dark" accent="#4fc3f7" …> → { ocean: { base: "dark", vars: {…} } }
function normalizeThemes(list) {
  var out = {};
  list.forEach(function (th) {
    var where = th.__line ? "line " + th.__line : "<theme>";
    var name = th.name;
    if (!name || !/^[a-z0-9_-]+$/.test(name)) fail(where, '<theme> needs a name of a-z, 0-9, "-" or "_"');
    if (isBuiltinTheme(name) || THEME_MODES.indexOf(name) !== -1) fail(where, 'theme name "' + name + '" is reserved');
    if (Object.prototype.hasOwnProperty.call(out, name)) fail(where, 'theme "' + name + '" is defined twice');
    var base = th.base || "dark";
    if (!isBuiltinTheme(base)) fail(where, 'base must be dark, light or black, not "' + base + '"');
    var vars = {};
    for (var k in th) {
      if (k === "name" || k === "base" || k === "__line") continue;
      if (THEME_VARS.indexOf(k) === -1) fail(where, '<theme> has no variable "' + k + '". Allowed: ' + THEME_VARS.join(", "));
      var v = String(th[k]);
      // Values end up in style.setProperty(); keep them to plain CSS value characters.
      if (!/^[#a-zA-Z0-9(),.%\s/+-]+$/.test(v)) fail(where, k + '="' + v + '" is not a valid CSS value');
      vars[k] = v;
    }
    out[name] = { base: base, vars: vars };
  });
  return out;
}

// "auto" picks daily, else hourly, else twice daily from what the weather entity supports.
var FORECAST_TYPES = ["auto", "daily", "hourly", "twice_daily"];

function normalizeWidgets(list, parentWhere) {
  if (!Array.isArray(list)) fail(parentWhere, "'widgets' must be a list");
  return list.map(function (w, i) {
    return normalizeWidget(w, parentWhere + ".widgets[" + i + "]");
  });
}

function normalizeWidget(w, where) {
  if (!isObject(w)) fail(where, "must be an object");
  // dashboard.html passes source line numbers along for better error messages.
  if (w.__line) where = "line " + w.__line;

  var out = { __where: where }; // removed again by resolveLinks()
  for (var k in w) if (k !== "__line") out[k] = w[k];
  if (w.entity != null) out.entity = entityId(w.entity, where);
  out.type = w.type || (w.entity ? widgetTypeFor(w.entity) : null);
  if (!out.type) fail(where, "needs a 'type' or an 'entity'");
  if (WIDGET_TYPES.indexOf(out.type) === -1) fail(where, "unknown widget type '" + out.type + "'. Known types: " + WIDGET_TYPES.join(", "));
  if (ENTITY_TYPES.indexOf(out.type) !== -1 && !out.entity) fail(where, "'" + out.type + "' needs an 'entity'");

  if (out.type === "stack") {
    if (w.direction !== "row" && w.direction !== "column") fail(where, "'stack' needs direction: row or column");
    if (!Array.isArray(w.widgets) || !w.widgets.length) fail(where, "'stack' needs a non-empty 'widgets' list");
    out.widgets = normalizeWidgets(w.widgets, where);
    // Default size from the children: a column is as tall as its children together,
    // a row as wide as its children together.
    var sumW = 0, sumH = 0, maxW = 1, maxH = 1;
    out.widgets.forEach(function (c) {
      if (c.type === "heading") fail(where, "a heading cannot be inside a stack");
      sumW += c.width; sumH += c.height;
      maxW = Math.max(maxW, c.width); maxH = Math.max(maxH, c.height);
    });
    var row = w.direction === "row";
    out.width = w.width != null ? span(w.width, where, "width") : Math.min(row ? sumW : maxW, MAX_SPAN);
    out.height = w.height != null ? span(w.height, where, "height") : Math.min(row ? maxH : sumH, MAX_SPAN);
    return out;
  }

  out.width = span(w.width, where, "width");
  out.height = span(w.height, where, "height");
  if (w.digits != null && !(w.digits >= 0 && w.digits <= 6 && Math.floor(w.digits) === w.digits)) {
    fail(where, "digits must be a whole number from 0 to 6");
  }
  if (w.step != null && !(w.step > 0)) fail(where, "step must be greater than 0");

  if (out.type === "forecast" || (out.type === "weather" && w.forecast != null)) {
    if (out.entity.split(".")[0] !== "weather") {
      fail(where, "a forecast needs a weather.* entity, not '" + out.entity + "'");
    }
    if (w.forecast != null && FORECAST_TYPES.indexOf(w.forecast) === -1) {
      fail(where, "forecast must be one of: " + FORECAST_TYPES.join(", "));
    }
    if (w.count != null && (w.count !== Math.floor(w.count) || w.count < 1 || w.count > 48)) {
      fail(where, "count must be a whole number from 1 to 48");
    }
    // Default heights that leave room for the forecast row.
    if (w.height == null) out.height = out.type === "forecast" ? 2 : 3;
  } else if (w.count != null) {
    fail(where, "count is only for forecasts");
  }

  if (out.type === "entities") {
    if (!Array.isArray(w.entities) || !w.entities.length) fail(where, "'entities' needs a non-empty 'entities' list");
    out.entities = w.entities.map(function (e, j) {
      var ew = e && e.__line ? "line " + e.__line : where + ".entities[" + j + "]";
      if (!isObject(e)) fail(ew, "must be an object");
      var copy = {};
      for (var key in e) if (key !== "__line") copy[key] = e[key];
      copy.entity = entityId(e.entity, ew);
      return copy;
    });
  }
  if (out.type === "card") {
    if (typeof w.html !== "string" || !w.html.trim()) fail(where, "'card' needs 'html' content");
    var tpl = compileTemplate(w.html, where);
    out.html = tpl.html;
    out.bindings = tpl.entities;
  }
  if (out.type === "action" && !w.service) fail(where, "'action' needs a 'service'");
  if (out.type === "link") {
    if ((w.to == null) === (w.href == null)) fail(where, '<link> needs either to="view path" or href="https://…"');
    if (w.href != null && !/^(https?:\/\/|\/|#)/i.test(String(w.href))) fail(where, 'href must start with http://, https://, / or #');
    if (w.to != null) out.to = String(w.to);
  }
  if (w.service != null && !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(String(w.service))) fail(where, "'service' must look like domain.service");
  return out;
}

/**
 * Turn {{ sensor.x }} / {{ sensor.x.attribute }} in card HTML into <span data-bind="…"> placeholders
 * that the card widget fills at runtime (via textContent, so states are never parsed as HTML).
 */
function compileTemplate(html, where) {
  var entities = [];
  var out = html.replace(/\{\{\s*([^}]*?)\s*\}\}/g, function (_, expr) {
    var m = /^([a-z0-9_]+\.[a-z0-9_]+)(\.[a-z0-9_]+)?$/.exec(expr);
    if (!m) fail(where, "invalid template {{ " + expr + " }}. Use {{ domain.entity }} or {{ domain.entity.attribute }}");
    if (entities.indexOf(m[1]) === -1) entities.push(m[1]);
    return '<span data-bind="' + expr + '"></span>';
  });
  return { html: out, entities: entities };
}

// Used when the app is built without a dashboard.html.
export function defaultConfig() {
  return normalize({ views: [{ title: "All", path: "all", type: "auto" }] });
}
