// Widgets for a single entity with simple controls: toggles, lights, buttons, covers, locks,
// thermostats, media players and sensors.
import { el } from "../dom.ts";
import { t } from "../i18n.ts";
import { domainOf, formatNumber, translateState } from "../format.ts";
import { UI_ICONS } from "../icon-defaults.ts";
import type { EntityOptions } from "../types.ts";
import {
  addButton, clickable, entityWidget, runAction, setBig, type Cfg, type Fill, type Frame, type Widget, type WidgetContext,
} from "./base.ts";

export function toggleSetup(f: Frame, cfg: EntityOptions, ctx: WidgetContext): Fill {
  var id = cfg.entity;
  // The switch is only a visual: tapping anywhere on the card toggles.
  var sw = el("span", "switch");
  sw.title = t("w.toggle");
  f.headActions.appendChild(sw);
  clickable(f, function () { ctx.callService(domainOf(id), "toggle", id); });
  return function (s) {
    sw.className = s.state === "on" ? "switch on" : "switch";
  };
}

export function lightSetup(f: Frame, cfg: Cfg<"light">, ctx: WidgetContext): Fill {
  var fillToggle = toggleSetup(f, cfg, ctx);
  var slider = el("input", "slider hidden");
  slider.type = "range";
  slider.min = "1";
  slider.max = "100";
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
    if (!dragging) slider.value = String(s.attributes.brightness != null ? Math.round(s.attributes.brightness / 2.55) : 0);
  };
}

export function buttonSetup(f: Frame, cfg: Cfg<"button">, ctx: WidgetContext) {
  // A scene's or button's state is only the time it was last pressed; not worth a line on the card.
  var domain = domainOf(cfg.entity);
  if (domain === "scene" || domain === "button" || domain === "input_button") f.state.className = "state hidden";
  addButton(f, cfg.label || (domainOf(cfg.entity) === "scene" ? t("w.activate") : t("w.run")));
  clickable(f, function () { runAction(cfg, ctx); });
}

export function coverSetup(f: Frame, cfg: Cfg<"cover">, ctx: WidgetContext) {
  addButton(f, "mdi:" + UI_ICONS.up, function () { ctx.callService("cover", "open_cover", cfg.entity); });
  addButton(f, "mdi:" + UI_ICONS.stop, function () { ctx.callService("cover", "stop_cover", cfg.entity); });
  addButton(f, "mdi:" + UI_ICONS.down, function () { ctx.callService("cover", "close_cover", cfg.entity); });
}

export function lockSetup(f: Frame, cfg: Cfg<"lock">, ctx: WidgetContext) {
  addButton(f, t("w.lock"), function () { ctx.callService("lock", "lock", cfg.entity); });
  addButton(f, t("w.unlock"), function () { ctx.callService("lock", "unlock", cfg.entity); });
}

export function climateSetup(f: Frame, cfg: Cfg<"climate">, ctx: WidgetContext) {
  var step = cfg.step || 0.5;
  function adjust(delta: number) {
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

export function mediaSetup(f: Frame, cfg: Cfg<"media">, ctx: WidgetContext) {
  addButton(f, "mdi:" + UI_ICONS.previous, function () { ctx.callService("media_player", "media_previous_track", cfg.entity); });
  addButton(f, "mdi:" + UI_ICONS.playPause, function () { ctx.callService("media_player", "media_play_pause", cfg.entity); });
  addButton(f, "mdi:" + UI_ICONS.next, function () { ctx.callService("media_player", "media_next_track", cfg.entity); });
}

export function sensorWidget(cfg: Cfg<"sensor">, ctx: WidgetContext): Widget {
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

