// Weather, forecasts and the sun.
import { el, clear } from "../dom.ts";
import { t } from "../i18n.ts";
import {
  domainOf, formatState, formatNumber, translateState, weatherText, formatTime, formatHour, parseIso,
} from "../format.ts";
import { setIcon, entityIcon } from "../icons.ts";
import { defaultIcon } from "../icon-defaults.ts";
import type { ForecastKind } from "../ha.ts";
import type { ForecastItem, ForecastType, HassAttributes, HassEntity } from "../types.ts";
import {
  entityWidget, setBig, type Cfg, type Fill, type Frame, type Widget, type WidgetContext,
} from "./base.ts";

export function weatherWidget(cfg: Cfg<"weather">, ctx: WidgetContext): Widget {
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

function forecastType(cfg: { forecast?: ForecastType }, s: HassEntity): ForecastKind {
  if (cfg.forecast && cfg.forecast !== "auto") return cfg.forecast;
  var sf = (s.attributes && s.attributes.supported_features) || 0;
  if (sf & FORECAST_FEATURES.daily) return "daily";
  if (sf & FORECAST_FEATURES.hourly) return "hourly";
  if (sf & FORECAST_FEATURES.twice_daily) return "twice_daily";
  return "daily";
}

function isToday(d: Date): boolean {
  var n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}

function forecastLabel(item: ForecastItem, type: ForecastKind): string {
  var d = parseIso(item.datetime);
  if (!d) return "";
  if (type === "hourly") return formatHour(d);
  if (type === "twice_daily" && item.is_daytime === false) return t("forecast.night");
  return isToday(d) ? t("forecast.today") : t("date.weekdaysShort").split(",")[d.getDay()] || "";
}

function degrees(v: number): string {
  return formatNumber(Math.round(v)) + "°";
}

function forecastItem(item: ForecastItem, type: ForecastKind, a: HassAttributes): HTMLElement {
  var node = el("div", "fc c-" + item.condition + (item.is_daytime === false ? " night" : ""));
  node.appendChild(el("div", "fc-label", forecastLabel(item, type)));
  var icon = el("span", "icon fc-icon");
  setIcon(icon, defaultIcon("weather", { state: item.condition || "" }), "");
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
function forecastStrip(f: Frame, cfg: Cfg<"weather" | "forecast">, ctx: WidgetContext): { el: HTMLElement; update: Fill } {
  var strip = el("div", "forecast");
  var type: ForecastKind | null = null;
  var unsubscribe: (() => void) | null = null;
  var items: ForecastItem[] | null = null;
  var failed = false;
  var last: HassEntity | null = null;

  function render() {
    clear(strip);
    if (!last || !type) return;
    var attrs = last.attributes;
    var shown = type;
    var list = (items || attrs.forecast || []).slice(0, cfg.count || 12);
    if (!list.length) {
      if (failed) strip.appendChild(el("div", "fc-none", t("forecast.none")));
      return;
    }
    list.forEach(function (item) { strip.appendChild(forecastItem(item, shown, attrs)); });
  }

  f.destroy = function () {
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
  };

  return {
    el: strip,
    update: function (s: HassEntity) {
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

export function forecastWidget(cfg: Cfg<"forecast">, ctx: WidgetContext): Widget {
  return entityWidget(cfg, ctx, function (f) {
    var strip = forecastStrip(f, cfg, ctx);
    f.body.appendChild(strip.el);
    f.baseClass += " forecast-card";
    return strip.update;
  });
}

// sun.sun: a large sun/moon icon, the state, and the next sunset or sunrise.
// One row: icon beside the text. Taller cards (height 2+): bigger icon centred above it.
export function sunWidget(cfg: Cfg<"sun">, ctx: WidgetContext): Widget {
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

