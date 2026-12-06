import { el, clear } from "./dom.js";
import { t } from "./i18n.js";
import {
  domainOf, nameOf, isOn, formatState, formatNumber, translateState,
  weatherText, formatTime, formatDate, parseIso,
} from "./format.js";
import { DOMAIN_WIDGET, widgetTypeFor } from "./widget-types.js";
import { fitText, ROW_HEIGHT, GAP } from "./layout.js";
import { setIcon, entityIcon } from "./icons.js";
import { UI_ICONS, defaultIcon } from "./icon-defaults.js";

/*
 * Widget = { el, entities, update(changedId), destroy? }
 *  - entities: entity_ids whose changes trigger update(), or "*" (all).
 *  - ctx: { getState(id), allStates(), callService(domain, service, entityId, data) }
 */

var PRESS_SERVICE = { script: "turn_on", scene: "turn_on", button: "press", input_button: "press" };

// cfg is already validated at build time (src/config.js); the checks here only guard
// against widgets created at runtime (the auto view).
export function createWidget(cfg, ctx) {
  var type = cfg.type || (cfg.entity ? widgetTypeFor(cfg.entity) : null);
  var factory = FACTORIES[type];
  if (!factory) return errorWidget(cfg, t("err.unknownWidget", type));
  var w = null;
  try {
    w = factory(cfg, ctx);
    w.update();
    return w;
  } catch (e) {
    console.error(e);
    // update() may have subscribed already (forecasts): release it with the failed widget.
    if (w && w.destroy) w.destroy();
    return errorWidget(cfg, e.message);
  }
}

// ---------- Shared card frame ----------

// Size in grid cells, read by layout.js. Taller cards get an h-N class that scales big text.
function sized(node, cfg) {
  var h = cfg.height || 1;
  node.setAttribute("data-w", cfg.width || 1);
  node.setAttribute("data-h", h);
  return h > 1 ? " h-" + Math.min(h, 4) : "";
}

/*
 * Card layout:
 *   .head     [.badge icon] [.titles: .name / .state] [.head-actions, e.g. a switch]
 *   .body     widget content (slider, big value, list…)
 *   .actions  bottom row of buttons (hidden while empty)
 */
function frame(cfg, extraClass) {
  var card = el("div", "card" + (extraClass ? " " + extraClass : ""));
  card.className += sized(card, cfg);
  var head = el("div", "head");
  var icon = el("span", "icon badge");
  var titles = el("div", "titles");
  var name = el("div", "name");
  var state = el("div", "state");
  var headActions = el("div", "head-actions");
  titles.appendChild(name);
  titles.appendChild(state);
  head.appendChild(icon);
  head.appendChild(titles);
  head.appendChild(headActions);
  var body = el("div", "body");
  var actions = el("div", "actions");
  card.appendChild(head);
  card.appendChild(body);
  card.appendChild(actions);
  return { card, head, icon, name, state, headActions, body, actions, baseClass: card.className };
}

// Make the whole card a tap target (wall tablets). Buttons inside simply bubble up to it.
function clickable(f, onClick) {
  f.baseClass += " clickable";
  f.card.className += " clickable";
  f.card.onclick = onClick;
}

// Set a big value and refit its font only when the text actually changed.
function setBig(node, text) {
  if (node.textContent === text) return;
  node.textContent = text;
  fitText(node);
}

// label: text, or "mdi:name" for an icon button.
function addButton(f, label, onClick, title) {
  var b = el("button", /^mdi:/.test(label) ? "icon-button" : null);
  if (/^mdi:/.test(label)) setIcon(b, label);
  else b.textContent = label;
  if (title) b.title = title;
  if (onClick) b.onclick = onClick;
  f.actions.appendChild(b);
  return b;
}

/**
 * Widget bound to one entity. setup(f, cfg, ctx) adds its own controls and may
 * return fill(s), which is called on every update.
 */
function entityWidget(cfg, ctx, setup) {
  var id = cfg.entity;
  var f = frame(cfg);
  // Domain class drives the "on" colour (lights amber, climate orange…), see style.css.
  f.baseClass += " d-" + domainOf(id);
  var fill = setup ? setup(f, cfg, ctx) : null;

  return {
    el: f.card,
    entities: [id],
    update() {
      var s = ctx.getState(id);
      var icon = entityIcon(id, s, cfg.icon);
      setIcon(f.icon, icon[0], icon[1]);
      if (!s) {
        f.name.textContent = cfg.name || id;
        f.state.textContent = t("w.notFoundId", id);
        f.card.className = f.baseClass + " missing";
        return;
      }
      f.name.textContent = cfg.name || nameOf(s);
      f.name.title = id;
      f.state.textContent = formatState(s);
      var cls = f.baseClass;
      if (isOn(s)) cls += " on";
      if (s.state === "unavailable") cls += " unavailable";
      f.card.className = cls;
      if (fill) fill(s);
    },
    destroy() {
      if (f.destroy) f.destroy();
    },
  };
}

// ---------- Widget types ----------

function toggleSetup(f, cfg, ctx) {
  // The switch is only a visual: tapping anywhere on the card toggles.
  var sw = el("span", "switch");
  sw.title = t("w.toggle");
  f.headActions.appendChild(sw);
  clickable(f, function () { ctx.callService(domainOf(cfg.entity), "toggle", cfg.entity); });
  return function (s) {
    sw.className = s.state === "on" ? "switch on" : "switch";
  };
}

function lightSetup(f, cfg, ctx) {
  var fillToggle = toggleSetup(f, cfg, ctx);
  var slider = el("input", "slider hidden");
  slider.type = "range";
  slider.min = 1;
  slider.max = 100;
  var dragging = false;
  slider.oninput = function () { dragging = true; };
  // Dragging the slider must not toggle the card.
  slider.onclick = function (e) { e.stopPropagation(); };
  slider.onchange = function () {
    dragging = false;
    ctx.callService("light", "turn_on", cfg.entity, { brightness_pct: parseInt(slider.value, 10) });
  };
  f.body.appendChild(slider);

  return function (s) {
    fillToggle(s);
    var modes = s.attributes.supported_color_modes;
    var dimmable = s.attributes.brightness != null || (modes && !(modes.length === 1 && modes[0] === "onoff"));
    slider.className = dimmable && cfg.slider !== false ? "slider" : "slider hidden";
    if (!dragging) slider.value = s.attributes.brightness != null ? Math.round(s.attributes.brightness / 2.55) : 0;
  };
}

function buttonSetup(f, cfg, ctx) {
  addButton(f, cfg.label || (domainOf(cfg.entity) === "scene" ? t("w.activate") : t("w.run")));
  clickable(f, function () { runAction(cfg, ctx); });
}

function runAction(cfg, ctx) {
  if (cfg.service) {
    var parts = String(cfg.service).split(".");
    ctx.callService(parts[0], parts[1], cfg.entity || null, cfg.data);
  } else if (cfg.entity) {
    var d = domainOf(cfg.entity);
    ctx.callService(d, PRESS_SERVICE[d] || "toggle", cfg.entity);
  }
}

function coverSetup(f, cfg, ctx) {
  addButton(f, "mdi:" + UI_ICONS.up, function () { ctx.callService("cover", "open_cover", cfg.entity); });
  addButton(f, "mdi:" + UI_ICONS.stop, function () { ctx.callService("cover", "stop_cover", cfg.entity); });
  addButton(f, "mdi:" + UI_ICONS.down, function () { ctx.callService("cover", "close_cover", cfg.entity); });
}

function lockSetup(f, cfg, ctx) {
  addButton(f, t("w.lock"), function () { ctx.callService("lock", "lock", cfg.entity); });
  addButton(f, t("w.unlock"), function () { ctx.callService("lock", "unlock", cfg.entity); });
}

function climateSetup(f, cfg, ctx) {
  var step = cfg.step || 0.5;
  function adjust(delta) {
    var s = ctx.getState(cfg.entity);
    var target = s && s.attributes.temperature;
    // Rounded so that e.g. 21.1 + 0.1 is sent as 21.2, not 21.200000000000003.
    if (target != null) {
      ctx.callService("climate", "set_temperature", cfg.entity, { temperature: Math.round((target + delta) * 100) / 100 });
    }
  }
  addButton(f, "mdi:" + UI_ICONS.minus, function () { adjust(-step); });
  addButton(f, "mdi:" + UI_ICONS.plus, function () { adjust(step); });
}

function mediaSetup(f, cfg, ctx) {
  addButton(f, "mdi:" + UI_ICONS.previous, function () { ctx.callService("media_player", "media_previous_track", cfg.entity); });
  addButton(f, "mdi:" + UI_ICONS.playPause, function () { ctx.callService("media_player", "media_play_pause", cfg.entity); });
  addButton(f, "mdi:" + UI_ICONS.next, function () { ctx.callService("media_player", "media_next_track", cfg.entity); });
}

function sensorWidget(cfg, ctx) {
  return entityWidget(cfg, ctx, function (f) {
    var big = el("div", "big");
    f.body.appendChild(big);
    f.state.className = "state hidden";
    return function (s) {
      var unit = s.attributes.unit_of_measurement;
      setBig(big, unit ? formatNumber(s.state, cfg.digits) + " " + unit : translateState(s.state));
    };
  });
}

function weatherWidget(cfg, ctx) {
  return entityWidget(cfg, ctx, function (f) {
    var big = el("div", "big");
    var details = el("div", "details");
    f.body.appendChild(big);
    f.body.appendChild(details);
    f.state.className = "state hidden";
    // forecast="…": a forecast row under the current weather.
    var strip = cfg.forecast ? forecastStrip(f, cfg, ctx) : null;
    if (strip) f.body.appendChild(strip.el);
    return function (s) {
      if (strip) strip.update(s);
      var a = s.attributes;
      // Not a weather.* entity (e.g. sensor.openweathermap_weather, whose state is text like
      // "light snow"): no temperature attribute, so show the entity's own state instead.
      if (a.temperature == null && domainOf(cfg.entity) !== "weather") {
        setBig(big, formatState(s));
        details.textContent = "";
        return;
      }
      setBig(big, a.temperature != null ? formatNumber(a.temperature) + " " + (a.temperature_unit || "°C") : "–");
      var parts = [weatherText(s.state)];
      if (a.humidity != null) parts.push(t("w.humidity", formatNumber(a.humidity)));
      if (a.wind_speed != null) parts.push(t("w.wind", formatNumber(a.wind_speed), a.wind_speed_unit || "km/h"));
      details.textContent = parts.join(" · ");
    };
  });
}

// ---------- Forecast ----------
// Home Assistant 2023.9+ sends forecasts only through weather/subscribe_forecast; older versions
// had them in the "forecast" attribute, which is used as a fallback.

var FORECAST_FEATURES = { daily: 1, hourly: 2, twice_daily: 4 };

function forecastType(cfg, s) {
  if (cfg.forecast && cfg.forecast !== "auto") return cfg.forecast;
  var sf = (s.attributes && s.attributes.supported_features) || 0;
  if (sf & FORECAST_FEATURES.daily) return "daily";
  if (sf & FORECAST_FEATURES.hourly) return "hourly";
  if (sf & FORECAST_FEATURES.twice_daily) return "twice_daily";
  return "daily";
}

function isToday(d) {
  var n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}

function forecastLabel(item, type) {
  var d = parseIso(item.datetime);
  if (!d) return "";
  if (type === "hourly") return formatTime(d, false);
  if (type === "twice_daily" && item.is_daytime === false) return t("forecast.night");
  return isToday(d) ? t("forecast.today") : t("date.weekdaysShort").split(",")[d.getDay()];
}

function degrees(v) {
  return formatNumber(Math.round(v)) + "°";
}

function forecastItem(item, type, a) {
  var node = el("div", "fc c-" + item.condition + (item.is_daytime === false ? " night" : ""));
  node.appendChild(el("div", "fc-label", forecastLabel(item, type)));
  var icon = el("span", "icon fc-icon");
  setIcon(icon, defaultIcon("weather", { state: item.condition }), "");
  node.appendChild(icon);
  node.appendChild(el("div", "fc-temp", item.temperature != null ? degrees(item.temperature) : "–"));
  node.appendChild(el("div", "fc-low", item.templow != null ? degrees(item.templow) : ""));
  var precip = "";
  if (item.precipitation_probability) precip = Math.round(item.precipitation_probability) + " %";
  else if (item.precipitation) precip = formatNumber(item.precipitation) + " " + (a.precipitation_unit || "mm");
  node.appendChild(el("div", "fc-precip", precip));
  return node;
}

// A row of forecast items. Items that do not fit wrap onto a hidden second line (style.css),
// so narrow cards simply show fewer of them.
function forecastStrip(f, cfg, ctx) {
  var strip = el("div", "forecast");
  var type = null, unsubscribe = null, items = null, failed = false, last = null;

  function render() {
    clear(strip);
    var list = items || (last && last.attributes.forecast) || [];
    list = list.slice(0, cfg.count || 12);
    if (!list.length) {
      if (failed) strip.appendChild(el("div", "fc-none", t("forecast.none")));
      return;
    }
    list.forEach(function (item) { strip.appendChild(forecastItem(item, type, last.attributes)); });
  }

  f.destroy = function () {
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
  };

  return {
    el: strip,
    update: function (s) {
      last = s;
      var want = forecastType(cfg, s);
      if (want !== type) {
        if (unsubscribe) unsubscribe();
        type = want;
        items = null;
        failed = false;
        unsubscribe = ctx.subscribe(
          { type: "weather/subscribe_forecast", entity_id: cfg.entity, forecast_type: type },
          function (ev) { items = ev.forecast || []; render(); },
          function (e) {
            // HA < 2023.9 does not know the command; the forecast attribute may still be there.
            console.error("forecast " + cfg.entity + ": " + e.message);
            failed = true;
            render();
          }
        );
      }
      render();
    },
  };
}

function forecastWidget(cfg, ctx) {
  return entityWidget(cfg, ctx, function (f) {
    var strip = forecastStrip(f, cfg, ctx);
    f.body.appendChild(strip.el);
    f.baseClass += " forecast-card";
    return strip.update;
  });
}

// sun.sun: a large sun/moon icon, the state, and the next sunset or sunrise.
// One row: icon beside the text. Taller cards (height 2+): bigger icon centred above it.
function sunWidget(cfg, ctx) {
  return entityWidget(cfg, ctx, function (f) {
    var hero = el("span", "icon hero");
    var text = el("div", "sun-text");
    var label = el("div", "sun-state");
    var next = el("div", "details");
    text.appendChild(label);
    text.appendChild(next);
    f.body.appendChild(hero);
    f.body.appendChild(text);
    f.body.className += " sun-body";
    // The hero icon replaces the small badge and the header's state line (style.css).
    return function (s) {
      var up = s.state === "above_horizon";
      var icon = entityIcon(cfg.entity, s, cfg.icon);
      setIcon(hero, icon[0], icon[1]);
      label.textContent = translateState(s.state);
      var when = parseIso(up ? s.attributes.next_setting : s.attributes.next_rising);
      next.textContent = when ? t(up ? "w.sunSets" : "w.sunRises", formatTime(when, false)) : "";
      if (up) f.card.className += " day";
    };
  });
}

// Several entities listed in one card.
function entitiesWidget(cfg, ctx) {
  var f = frame(cfg, "list");
  setIcon(f.icon, cfg.icon);
  f.name.textContent = cfg.title || cfg.name || "";
  if (!cfg.title && !cfg.name) f.card.removeChild(f.card.firstChild);
  f.card.removeChild(f.card.lastChild); // no bottom row

  var items = (cfg.entities || []).map(function (e) {
    return typeof e === "string" ? { entity: e } : e;
  });
  var rows = items.map(function (item) {
    var row = el("div", "list-row d-" + domainOf(item.entity));
    var icon = el("span", "icon badge small");
    var name = el("span", "name");
    var state = el("span", "state");
    row.appendChild(icon);
    row.appendChild(name);
    row.appendChild(state);
    var d = domainOf(item.entity);
    var toggleable = DOMAIN_WIDGET[d] === "toggle" || d === "light";
    var pressable = !!PRESS_SERVICE[d];
    if (toggleable || pressable) {
      row.className += " clickable";
      row.onclick = function () { runAction(item, ctx); };
    }
    f.body.appendChild(row);
    return { item, row, icon, name, state, baseClass: row.className };
  });

  return {
    el: f.card,
    entities: items.map(function (i) { return i.entity; }),
    update() {
      rows.forEach(function (r) {
        var s = ctx.getState(r.item.entity);
        var icon = entityIcon(r.item.entity, s, r.item.icon);
        setIcon(r.icon, icon[0], icon[1]);
        r.name.textContent = r.item.name || (s ? nameOf(s) : r.item.entity);
        r.state.textContent = s ? formatState(s) : t("w.notFound");
        r.row.className = r.baseClass + (s && isOn(s) ? " on" : "") + (s ? "" : " missing");
      });
    },
  };
}

function headingWidget(cfg) {
  var h = el("div", "widget-heading", cfg.text || cfg.title || "");
  h.setAttribute("data-w", "full");
  return { el: h, entities: [], update() {} };
}

function clockWidget(cfg) {
  var f = frame(cfg, "clock");
  f.card.removeChild(f.card.firstChild);
  f.card.removeChild(f.card.lastChild);
  var time = el("div", "big");
  var date = el("div", "details");
  f.body.appendChild(time);
  if (cfg.date !== false) f.body.appendChild(date);

  function tick() {
    var now = new Date();
    setBig(time, formatTime(now, !!cfg.seconds));
    date.textContent = formatDate(now);
  }
  var timer = setInterval(tick, 1000);
  return {
    el: f.card,
    entities: [],
    update: tick,
    destroy() { clearInterval(timer); },
  };
}

// A plain button without an entity (e.g. service: light.turn_off + data).
function actionWidget(cfg, ctx) {
  var f = frame(cfg);
  setIcon(f.icon, cfg.icon || "mdi:" + UI_ICONS.action);
  f.name.textContent = cfg.name || cfg.service || t("w.action");
  addButton(f, cfg.label || t("w.run"));
  clickable(f, function () { runAction(cfg, ctx); });
  return { el: f.card, entities: cfg.entity ? [cfg.entity] : [], update() {} };
}

// <link to="view path"> opens another view (usually a subview); <link href="…"> opens a URL.
// With entity="…" the card also shows that entity's state, e.g. a room's temperature.
function linkWidget(cfg, ctx) {
  function go() {
    if (cfg.href) location.href = cfg.href;
    else location.hash = "#" + encodeURIComponent(cfg.to);
  }
  function chevron(f) {
    var c = el("span", "icon link-chevron");
    setIcon(c, "mdi:" + (cfg.href && !/^#/.test(cfg.href) ? UI_ICONS.external : UI_ICONS.link));
    f.headActions.appendChild(c);
    f.baseClass += " link-card";
    clickable(f, go);
  }
  if (cfg.entity) {
    return entityWidget(cfg, ctx, function (f) { chevron(f); return null; });
  }
  var f = frame(cfg);
  setIcon(f.icon, cfg.icon || "mdi:" + UI_ICONS.link);
  f.name.textContent = cfg.name || cfg.href || cfg.to;
  chevron(f);
  f.card.className = f.baseClass;
  return { el: f.card, entities: [], update() {} };
}

function errorWidget(cfg, message) {
  var f = frame(cfg, "error");
  setIcon(f.icon, "mdi:" + UI_ICONS.error);
  f.name.textContent = cfg.name || cfg.entity || cfg.type || t("w.error");
  f.state.textContent = message;
  return { el: f.card, entities: [], update() {} };
}

// Row or column of child widgets sharing one grid area.
function stackWidget(cfg, ctx) {
  var row = cfg.direction === "row";
  var box = el("div", "stack " + (row ? "row" : "column"));
  sized(box, cfg);
  var children = cfg.widgets.map(function (c) {
    var w = createWidget(c, ctx);
    var h = c.height || 1;
    // Inside a stack the child's own size becomes its share: width in a row, height in a column.
    if (row) {
      w.el.style.webkitFlex = (c.width || 1) + " 1 0px";
      w.el.style.flex = (c.width || 1) + " 1 0px";
    } else {
      w.el.style.minHeight = h * ROW_HEIGHT + (h - 1) * GAP + "px";
      w.el.style.webkitFlex = h + " 1 auto";
      w.el.style.flex = h + " 1 auto";
    }
    box.appendChild(w.el);
    return w;
  });

  var entities = [];
  children.forEach(function (w) {
    (w.entities === "*" ? [] : w.entities).forEach(function (id) {
      if (entities.indexOf(id) === -1) entities.push(id);
    });
  });

  return {
    el: box,
    entities: entities,
    update(changedId) {
      children.forEach(function (w) {
        if (!changedId || w.entities.indexOf(changedId) !== -1) w.update(changedId);
      });
    },
    destroy() {
      children.forEach(function (w) { if (w.destroy) w.destroy(); });
    },
  };
}

// Free-form HTML from the dashboard author. {{ }} bindings were compiled to
// <span data-bind="entity[.attribute]"> at build time and are filled via textContent.
function cardWidget(cfg, ctx) {
  var f = frame(cfg, "html-card");
  f.card.removeChild(f.card.lastChild); // no bottom row
  if (cfg.name || cfg.icon) {
    setIcon(f.icon, cfg.icon);
    f.name.textContent = cfg.name || "";
  } else {
    f.card.removeChild(f.card.firstChild);
  }
  f.body.innerHTML = cfg.html;

  var spans = f.body.querySelectorAll("[data-bind]");
  var binds = [];
  for (var i = 0; i < spans.length; i++) {
    var parts = spans[i].getAttribute("data-bind").split(".");
    binds.push({ node: spans[i], entity: parts[0] + "." + parts[1], attr: parts[2] || null });
  }

  return {
    el: f.card,
    entities: cfg.bindings,
    update() {
      binds.forEach(function (b) {
        var s = ctx.getState(b.entity);
        var text;
        if (!s) text = "–";
        else if (b.attr) text = s.attributes[b.attr] != null ? String(s.attributes[b.attr]) : "–";
        else if (cfg.digits != null && !isNaN(parseFloat(s.state))) {
          // <card digits="1"> rounds numeric states in bindings.
          var unit = s.attributes.unit_of_measurement;
          text = formatNumber(s.state, cfg.digits) + (unit ? " " + unit : "");
        } else text = formatState(s);
        if (b.node.textContent !== text) b.node.textContent = text;
      });
      var bigs = f.body.querySelectorAll(".big");
      for (var j = 0; j < bigs.length; j++) fitText(bigs[j]);
    },
  };
}

var FACTORIES = {
  entity: function (cfg, ctx) { return entityWidget(cfg, ctx); },
  toggle: function (cfg, ctx) { return entityWidget(cfg, ctx, toggleSetup); },
  light: function (cfg, ctx) { return entityWidget(cfg, ctx, lightSetup); },
  button: function (cfg, ctx) { return entityWidget(cfg, ctx, buttonSetup); },
  cover: function (cfg, ctx) { return entityWidget(cfg, ctx, coverSetup); },
  lock: function (cfg, ctx) { return entityWidget(cfg, ctx, lockSetup); },
  climate: function (cfg, ctx) { return entityWidget(cfg, ctx, climateSetup); },
  media: function (cfg, ctx) { return entityWidget(cfg, ctx, mediaSetup); },
  sensor: sensorWidget,
  weather: weatherWidget,
  sun: sunWidget,
  link: linkWidget,
  forecast: forecastWidget,
  entities: entitiesWidget,
  heading: headingWidget,
  clock: clockWidget,
  action: actionWidget,
  stack: stackWidget,
  card: cardWidget,
};
