// The simulated home behind the demo build (src/demo/socket.ts): every entity the example
// dashboards use, what services do to them, and slow changes over time (temperatures drift,
// power use varies, the sun follows the viewer's clock). Shared by every connection on the page,
// so a reconnect keeps what the visitor changed.
import type { ForecastItem, HassAttributes, HassEntity, ServiceData } from "../types.ts";

export type StateListener = (entityId: string, oldState: HassEntity | null, newState: HassEntity) => void;

var states = new Map<string, HassEntity>();
var listeners: StateListener[] = [];
var started = false;

function add(entityId: string, state: string, attributes: HassAttributes) {
  states.set(entityId, { entity_id: entityId, state: state, attributes: attributes });
}

function light(entityId: string, name: string, on: boolean, pct: number) {
  add(entityId, on ? "on" : "off", {
    friendly_name: name,
    supported_color_modes: ["brightness"],
    brightness: on ? Math.round(pct * 2.55) : null,
  });
}

function temperature(entityId: string, name: string, value: number) {
  add(entityId, value.toFixed(2), { friendly_name: name, unit_of_measurement: "°C", device_class: "temperature", state_class: "measurement" });
}

function climate(entityId: string, name: string, current: number, target: number, max: number) {
  add(entityId, "heat", {
    friendly_name: name, current_temperature: current, temperature: target,
    min_temp: 5, max_temp: max, target_temp_step: 0.5, hvac_modes: ["off", "heat"], hvac_action: current < target ? "heating" : "idle",
  });
}

// ---------- Sun ----------

/** Sunrise and sunset today, in the viewer's time zone: 7:30 and 17:30, close enough for a demo. */
function sunTimes(now: Date): { rise: Date; set: Date } {
  var rise = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7, 30);
  var set = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 30);
  return { rise: rise, set: set };
}

function sunState(now: Date): HassEntity {
  var day = 86400e3;
  var t = sunTimes(now);
  var up = now >= t.rise && now < t.set;
  return {
    entity_id: "sun.sun",
    state: up ? "above_horizon" : "below_horizon",
    attributes: {
      friendly_name: "Sun",
      next_rising: new Date(now >= t.rise ? t.rise.getTime() + day : t.rise.getTime()).toISOString(),
      next_setting: new Date(now >= t.set ? t.set.getTime() + day : t.set.getTime()).toISOString(),
    },
  };
}

// ---------- Initial states ----------

function reset() {
  var now = new Date();
  states.clear();
  states.set("sun.sun", sunState(now));
  add("weather.home", "partlycloudy", {
    friendly_name: "Home", temperature: -2.4, humidity: 86, wind_speed: 14, pressure: 1012,
    temperature_unit: "°C", wind_speed_unit: "km/h", precipitation_unit: "mm", supported_features: 3,
  });
  add("binary_sensor.someone_home", "on", { friendly_name: "Someone home", device_class: "presence" });

  // House
  temperature("sensor.outdoor_temperature", "Outdoor temperature", -2.4);
  temperature("sensor.living_room_temperature", "Living room temperature", 21.3);
  temperature("sensor.fridge_temperature", "Fridge temperature", 4.2);
  temperature("sensor.freezer_temperature", "Freezer temperature", -18.6);
  add("lock.front_door", "locked", { friendly_name: "Front door" });
  add("binary_sensor.back_door", "off", { friendly_name: "Back door", device_class: "door" });
  add("binary_sensor.kitchen_window", "off", { friendly_name: "Kitchen window", device_class: "window" });
  add("binary_sensor.washing_machine", "on", { friendly_name: "Washing machine", device_class: "running" });
  add("cover.garage_door", "closed", { friendly_name: "Garage door", device_class: "garage", current_position: 0 });
  climate("climate.living_room", "Living room", 21.3, 21.5, 30);
  light("light.kitchen", "Kitchen", true, 80);
  light("light.kitchen_island", "Kitchen island", false, 60);
  light("light.living_room", "Living room", true, 45);
  light("light.floor_lamp", "Floor lamp", false, 30);
  light("light.hallway", "Hallway", false, 100);
  light("light.bedroom", "Bedroom", false, 25);
  light("light.porch", "Porch", true, 100);
  add("switch.coffee_maker", "off", { friendly_name: "Coffee maker" });
  add("switch.dishwasher", "off", { friendly_name: "Dishwasher" });
  add("media_player.living_room_tv", "paused", { friendly_name: "Living room TV", media_title: "Northern Lights", supported_features: 21437 });
  add("media_player.kitchen_speaker", "playing", { friendly_name: "Kitchen speaker", media_title: "Morning Radio", supported_features: 21437 });
  add("cover.living_room_blinds", "open", { friendly_name: "Living room blinds", current_position: 70 });
  add("scene.morning", "2026-12-06T07:00:00+00:00", { friendly_name: "Morning" });
  add("scene.evening", "2026-12-05T18:00:00+00:00", { friendly_name: "Evening" });
  add("sensor.electricity_price", "8.42", { friendly_name: "Electricity price", unit_of_measurement: "c/kWh", icon: "mdi:cash" });
  add("sensor.grid_power", "640", { friendly_name: "Grid power", unit_of_measurement: "W", device_class: "power" });
  add("sensor.energy_today", "7.8", { friendly_name: "Energy today", unit_of_measurement: "kWh", device_class: "energy" });

  // Summer cottage (examples/cottage.html)
  temperature("sensor.cottage_temperature", "Cottage temperature", 12.6);
  temperature("sensor.lake_temperature", "Lake temperature", 1.8);
  climate("climate.sauna", "Sauna", 18, 80, 110);
  climate("climate.heat_pump", "Heat pump", 12.6, 14, 30);
  add("switch.water_heater", "off", { friendly_name: "Water heater" });
  add("lock.cottage_door", "locked", { friendly_name: "Cottage door" });
  light("light.terrace", "Terrace", false, 100);
  light("light.pier", "Pier", false, 100);
  add("sensor.cottage_power", "310", { friendly_name: "Cottage power", unit_of_measurement: "W", device_class: "power" });
}

// ---------- Changes ----------

function set(entityId: string, state: string, attributes?: HassAttributes) {
  var old = states.get(entityId) || null;
  var next: HassEntity = {
    entity_id: entityId,
    state: state,
    attributes: Object.assign({}, old ? old.attributes : {}, attributes || {}),
  };
  states.set(entityId, next);
  listeners.forEach(function (l) { l(entityId, old, next); });
}

function round(n: number, digits: number): number {
  var f = Math.pow(10, digits);
  return Math.round(n * f) / f;
}

/** Moves a numeric sensor by up to ±step, within [min, max]. */
function drift(entityId: string, step: number, min: number, max: number, digits: number) {
  var s = states.get(entityId);
  if (!s) return;
  var v = parseFloat(s.state) + (Math.random() * 2 - 1) * step;
  set(entityId, round(Math.min(max, Math.max(min, v)), digits).toFixed(digits));
}

/** Moves a thermostat's room a little towards its target. */
function heat(entityId: string, rate: number) {
  var s = states.get(entityId);
  if (!s || s.attributes.current_temperature == null || s.attributes.temperature == null) return;
  var current = s.attributes.current_temperature;
  var target = s.attributes.temperature;
  var heating = s.state === "heat" && current < target;
  var next = heating ? Math.min(target, current + rate) : Math.max(current - rate / 4, 10);
  if (Math.abs(next - current) < 0.01 && (heating ? "heating" : "idle") === s.attributes.hvac_action) return;
  set(entityId, s.state, { current_temperature: round(next, 1), hvac_action: heating ? "heating" : "idle" });
}

function tick() {
  var now = new Date();
  var sun = sunState(now);
  var oldSun = states.get("sun.sun");
  if (!oldSun || oldSun.state !== sun.state) set("sun.sun", sun.state, sun.attributes);

  drift("sensor.outdoor_temperature", 0.15, -6, 1, 2);
  drift("sensor.fridge_temperature", 0.1, 3.5, 5, 2);
  drift("sensor.freezer_temperature", 0.1, -19.5, -17.5, 2);
  drift("sensor.lake_temperature", 0.05, 1, 3, 2);
  heat("climate.living_room", 0.05);
  heat("climate.sauna", 2);
  heat("climate.heat_pump", 0.1);
  var room = states.get("climate.living_room");
  if (room && room.attributes.current_temperature != null) {
    set("sensor.living_room_temperature", round(room.attributes.current_temperature + Math.random() * 0.1, 2).toFixed(2));
  }
  var cottage = states.get("climate.heat_pump");
  if (cottage && cottage.attributes.current_temperature != null) {
    set("sensor.cottage_temperature", round(cottage.attributes.current_temperature, 2).toFixed(2));
  }

  // Power follows what is switched on, plus noise; energy adds up.
  var watts = 350 + Math.random() * 250;
  states.forEach(function (s) {
    if (s.entity_id.indexOf("light.") === 0 && s.state === "on" && s.attributes.brightness != null) watts += s.attributes.brightness / 4;
  });
  if (isOn("switch.coffee_maker")) watts += 1200;
  if (isOn("switch.dishwasher")) watts += 1800;
  set("sensor.grid_power", String(Math.round(watts)));
  var energy = states.get("sensor.energy_today");
  if (energy) set("sensor.energy_today", (parseFloat(energy.state) + watts / 1000 / 720).toFixed(2));
  var cottageWatts = 250 + Math.random() * 80 + (isOn("switch.water_heater") ? 2000 : 0) + (sauna() ? 6000 : 0);
  set("sensor.cottage_power", String(Math.round(cottageWatts)));
  // A price per hour of the day: cheap at night, dearer in the morning and evening.
  var h = now.getHours();
  set("sensor.electricity_price", (6 + 5 * Math.sin(((h - 6) / 24) * 2 * Math.PI) + (h >= 17 && h <= 20 ? 6 : 0)).toFixed(2));
}

function isOn(entityId: string): boolean {
  var s = states.get(entityId);
  return !!s && s.state === "on";
}

function sauna(): boolean {
  var s = states.get("climate.sauna");
  return !!s && s.state === "heat" && s.attributes.hvac_action === "heating";
}

// Changes that take a moment, like a garage door moving.
function later(ms: number, fn: () => void) {
  setTimeout(fn, ms);
}

var TRACKS = ["Morning Radio", "Northern Lights", "Rain on the Roof", "Slow Sunday", "Midnight Train"];

/** Applies a service call, as Home Assistant would. Unknown services do nothing. */
export function callService(domain: string, service: string, entityId: string | null, data: ServiceData) {
  var target = entityId || (typeof data.entity_id === "string" ? data.entity_id : null);
  if (target === "all") {
    states.forEach(function (s) {
      if (s.entity_id.indexOf(domain + ".") === 0) callService(domain, service, s.entity_id, {});
    });
    return;
  }
  if (!target) return;
  var id = target;
  var s = states.get(id);
  if (!s) return;

  switch (domain + "." + service) {
    case "scene.turn_on":
      set(id, new Date().toISOString());
      if (id === "scene.morning") {
        ["light.kitchen", "light.hallway"].forEach(function (l) { set(l, "on", { brightness: 255 }); });
        set("cover.living_room_blinds", "open", { current_position: 100 });
        set("switch.coffee_maker", "on");
      } else if (id === "scene.evening") {
        ["light.living_room", "light.floor_lamp"].forEach(function (l) { set(l, "on", { brightness: 90 }); });
        ["light.kitchen", "light.kitchen_island", "light.hallway"].forEach(function (l) { set(l, "off", { brightness: null }); });
        set("cover.living_room_blinds", "closed", { current_position: 0 });
      }
      return;
    case "lock.lock":
    case "lock.unlock": {
      var locking = service === "lock";
      set(id, locking ? "locking" : "unlocking");
      later(1200, function () { set(id, locking ? "locked" : "unlocked"); });
      return;
    }
    case "cover.open_cover":
    case "cover.close_cover":
      moveCover(id, service === "open_cover" ? 100 : 0);
      return;
    case "cover.stop_cover":
      coverTarget[id] = null;
      set(id, (s.attributes.current_position || 0) > 0 ? "open" : "closed");
      return;
    case "climate.set_temperature":
      if (typeof data.temperature === "number") set(id, s.state, { temperature: data.temperature });
      return;
    case "media_player.media_play_pause":
      set(id, s.state === "playing" ? "paused" : "playing");
      return;
    case "media_player.media_next_track":
    case "media_player.media_previous_track": {
      var i = TRACKS.indexOf(String(s.attributes.media_title));
      var step = service === "media_next_track" ? 1 : TRACKS.length - 1;
      set(id, "playing", { media_title: TRACKS[(i + step) % TRACKS.length] || null });
      return;
    }
  }

  // toggle / turn_on / turn_off for lights, switches and the like.
  var on = service === "toggle" ? s.state !== "on" : service === "turn_on" ? true : service === "turn_off" ? false : null;
  if (on === null) return;
  if (domain === "light" || domain === "homeassistant" || domain === "switch" || domain === "input_boolean" || domain === "fan") {
    var attrs: HassAttributes = {};
    if (id.indexOf("light.") === 0) {
      var pct = data.brightness_pct;
      attrs.brightness = !on ? null : typeof pct === "number" ? Math.round(pct * 2.55) : s.attributes.brightness || 255;
    }
    set(id, on ? "on" : "off", attrs);
  }
}

// Covers move 10 % every 300 ms, so the position can be watched changing.
var coverTarget: Record<string, number | null> = {};
function moveCover(id: string, target: number) {
  var moving = coverTarget[id] != null;
  coverTarget[id] = target;
  if (moving) return;
  (function step() {
    var s = states.get(id);
    var goal = coverTarget[id];
    if (!s || goal == null) return;
    var pos = s.attributes.current_position || 0;
    if (pos === goal) {
      coverTarget[id] = null;
      set(id, pos > 0 ? "open" : "closed");
      return;
    }
    var next = pos < goal ? Math.min(goal, pos + 10) : Math.max(goal, pos - 10);
    set(id, pos < goal ? "opening" : "closing", { current_position: next });
    later(300, step);
  })();
}

// ---------- Forecast ----------

var CONDITIONS = ["partlycloudy", "cloudy", "snowy", "snowy", "cloudy", "sunny", "partlycloudy", "rainy", "cloudy", "sunny"];

export function forecast(type: string): ForecastItem[] {
  var hourly = type === "hourly";
  var now = new Date();
  var start = hourly
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  var items: ForecastItem[] = [];
  for (var i = 0; i < (hourly ? 24 : 7); i++) {
    var when = new Date(start.getTime() + i * (hourly ? 3600e3 : 86400e3));
    var condition = CONDITIONS[(i + (hourly ? 0 : 3)) % CONDITIONS.length] || "cloudy";
    var item: ForecastItem = {
      datetime: when.toISOString(),
      condition: hourly && (when.getHours() < 8 || when.getHours() >= 17) && condition === "sunny" ? "clear-night" : condition,
      temperature: round(hourly ? -2 + 2 * Math.sin(((when.getHours() - 9) / 24) * 2 * Math.PI) : -1 + ((i * 7) % 5) - 2, 1),
      precipitation: condition === "snowy" || condition === "rainy" ? round(0.4 + (i % 3) * 0.6, 1) : 0,
    };
    if (!hourly) item.templow = round((item.temperature || 0) - 4 - (i % 3), 1);
    items.push(item);
  }
  return items;
}

// ---------- API for the socket ----------

/** Every entity's state, starting the simulation on first use. */
export function allStates(): HassEntity[] {
  if (!started) {
    started = true;
    reset();
    setInterval(tick, 5000);
  }
  var list: HassEntity[] = [];
  states.forEach(function (s) { list.push(s); });
  return list;
}

/** Calls listener on every state change; returns a function that stops it. */
export function onStateChanged(listener: StateListener): () => void {
  listeners.push(listener);
  return function () {
    var i = listeners.indexOf(listener);
    if (i !== -1) listeners.splice(i, 1);
  };
}
