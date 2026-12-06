// Default MDI icons per domain / device class / state, modelled on Home Assistant's own defaults.
// Pure data with no DOM access: the build (build/vite-plugin-dashboard.ts) imports ALL_DEFAULT_ICONS to
// bundle these icons and to check that every name exists in @mdi/js.

import type { HassAttributes } from "./types.ts";

/** [icon when "on"/open/active, icon otherwise] */
type Pair = readonly [string, string];
/** Icons by device class or state, with a default for anything not listed. */
type Table<T> = { _default: T; [key: string]: T | undefined };

// [icon when "on"/open/active, icon otherwise]
var BINARY_SENSOR: Table<Pair> = {
  battery: ["battery-alert", "battery"],
  battery_charging: ["battery-charging", "battery"],
  cold: ["snowflake", "thermometer"],
  connectivity: ["check-network-outline", "close-network-outline"],
  door: ["door-open", "door-closed"],
  garage_door: ["garage-open", "garage"],
  gas: ["alert-circle", "check-circle"],
  heat: ["fire", "thermometer"],
  light: ["brightness-7", "brightness-5"],
  lock: ["lock-open-variant", "lock"],
  moisture: ["water-alert", "water-off"],
  motion: ["motion-sensor", "motion-sensor-off"],
  occupancy: ["home", "home-outline"],
  opening: ["square-outline", "square"],
  plug: ["power-plug", "power-plug-off"],
  power: ["power-plug", "power-plug-off"],
  presence: ["home", "home-outline"],
  problem: ["alert-circle", "check-circle"],
  running: ["play", "stop"],
  safety: ["alert-circle", "check-circle"],
  smoke: ["smoke-detector-variant-alert", "smoke-detector-variant"],
  sound: ["music-note", "music-note-off"],
  tamper: ["alert-circle", "check-circle"],
  update: ["package-up", "package"],
  vibration: ["vibrate", "crop-portrait"],
  window: ["window-open", "window-closed"],
  _default: ["checkbox-marked-circle", "checkbox-blank-circle-outline"],
};

var SENSOR: Table<string> = {
  apparent_power: "flash",
  aqi: "air-filter",
  atmospheric_pressure: "thermometer-lines",
  battery: "battery",
  carbon_dioxide: "molecule-co2",
  carbon_monoxide: "molecule-co",
  current: "current-ac",
  date: "calendar",
  distance: "arrow-left-right",
  duration: "progress-clock",
  energy: "lightning-bolt",
  frequency: "sine-wave",
  gas: "meter-gas",
  humidity: "water-percent",
  illuminance: "brightness-5",
  moisture: "water-percent",
  monetary: "cash",
  pm1: "blur",
  pm10: "blur",
  pm25: "blur",
  power: "flash",
  power_factor: "angle-acute",
  precipitation: "weather-rainy",
  precipitation_intensity: "weather-pouring",
  pressure: "gauge",
  signal_strength: "wifi",
  sound_pressure: "ear-hearing",
  speed: "speedometer",
  temperature: "thermometer",
  timestamp: "clock-outline",
  volatile_organic_compounds: "molecule",
  voltage: "sine-wave",
  volume: "car-coolant-level",
  water: "water",
  weight: "weight",
  wind_speed: "weather-windy",
  _default: "eye",
};

var COVER: Table<Pair> = {
  awning: ["awning-outline", "awning-outline"],
  blind: ["blinds-open", "blinds"],
  curtain: ["curtains", "curtains-closed"],
  door: ["door-open", "door-closed"],
  garage: ["garage-open", "garage"],
  gate: ["gate-open", "gate"],
  shade: ["roller-shade", "roller-shade-closed"],
  shutter: ["window-shutter-open", "window-shutter"],
  window: ["window-open", "window-closed"],
  _default: ["window-shutter-open", "window-shutter"],
};

var WEATHER: Table<string> = {
  "clear-night": "weather-night",
  cloudy: "weather-cloudy",
  exceptional: "alert-circle-outline",
  fog: "weather-fog",
  hail: "weather-hail",
  lightning: "weather-lightning",
  "lightning-rainy": "weather-lightning-rainy",
  partlycloudy: "weather-partly-cloudy",
  pouring: "weather-pouring",
  rainy: "weather-rainy",
  snowy: "weather-snowy",
  "snowy-rainy": "weather-snowy-rainy",
  sunny: "weather-sunny",
  windy: "weather-windy",
  "windy-variant": "weather-windy-variant",
  _default: "weather-partly-cloudy",
};

// Domains with on/off icons: [on, off]
var TOGGLE: Record<string, Pair | undefined> = {
  automation: ["robot", "robot-off"],
  fan: ["fan", "fan-off"],
  humidifier: ["air-humidifier", "air-humidifier-off"],
  input_boolean: ["check-circle-outline", "close-circle-outline"],
  light: ["lightbulb", "lightbulb-outline"],
  remote: ["remote", "remote-off"],
  siren: ["bullhorn", "bullhorn-outline"],
  switch: ["toggle-switch-variant", "toggle-switch-variant-off"],
};

// Domains with a single icon.
var DOMAIN: Record<string, string | undefined> = {
  alarm_control_panel: "shield-home",
  button: "button-pointer",
  calendar: "calendar",
  camera: "video",
  climate: "thermostat",
  counter: "counter",
  date: "calendar",
  datetime: "calendar-clock",
  device_tracker: "account",
  event: "eye-check",
  image: "image",
  input_button: "button-pointer",
  input_datetime: "calendar-clock",
  input_number: "ray-vertex",
  input_select: "format-list-bulleted",
  input_text: "form-textbox",
  number: "ray-vertex",
  scene: "palette",
  script: "script-text",
  select: "format-list-bulleted",
  text: "form-textbox",
  time: "clock-outline",
  timer: "timer-outline",
  update: "package-up",
  vacuum: "robot-vacuum",
  valve: "valve",
  water_heater: "thermometer",
  zone: "map-marker-radius",
};

var OTHER = {
  lockLocked: "lock",
  lockUnlocked: "lock-open-variant",
  lockJammed: "lock-alert",
  mediaOn: "speaker",
  mediaOff: "speaker-off",
  tvOn: "television",
  tvOff: "television-off",
  personHome: "account",
  personAway: "account-arrow-right",
  sunUp: "white-balance-sunny",
  sunDown: "weather-night",
  fallback: "bookmark",
};

var ACTIVE = ["on", "open", "opening", "closing", "unlocked", "home", "playing", "detected", "problem"];

function pick(pair: Pair, active: boolean): string {
  return "mdi:" + pair[active ? 0 : 1];
}

/**
 * Default icon for an entity: "mdi:<name>".
 * s may be undefined (entity missing) – then only the domain is used.
 */
export function defaultIcon(domain: string, s?: { state: string; attributes?: HassAttributes } | null): string {
  var state = s ? s.state : "";
  var a: HassAttributes = (s && s.attributes) || {};
  var deviceClass = a.device_class || "";
  var active = ACTIVE.indexOf(state) !== -1;

  var toggle = TOGGLE[domain];
  if (toggle) return pick(toggle, active);
  var single = DOMAIN[domain];
  if (single) return "mdi:" + single;

  switch (domain) {
    case "binary_sensor":
      return pick(BINARY_SENSOR[deviceClass] || BINARY_SENSOR._default, state === "on");
    case "sensor":
      return "mdi:" + (SENSOR[deviceClass] || SENSOR._default);
    case "cover":
      return pick(COVER[deviceClass] || COVER._default, state !== "closed");
    case "weather":
      return "mdi:" + (WEATHER[state] || WEATHER._default);
    case "lock":
      return "mdi:" + (state === "jammed" ? OTHER.lockJammed : state === "locked" ? OTHER.lockLocked : OTHER.lockUnlocked);
    case "media_player":
      return "mdi:" + (a.device_class === "tv" ? (state === "off" ? OTHER.tvOff : OTHER.tvOn) : (state === "off" ? OTHER.mediaOff : OTHER.mediaOn));
    case "person":
      return "mdi:" + (state === "not_home" ? OTHER.personAway : OTHER.personHome);
    case "sun":
      return "mdi:" + (state === "below_horizon" ? OTHER.sunDown : OTHER.sunUp);
  }
  return "mdi:" + OTHER.fallback;
}

// Icons the UI itself uses (not tied to an entity).
export var UI_ICONS = {
  error: "alert-circle",
  action: "gesture-tap-button",
  settings: "cog",
  up: "arrow-up",
  stop: "stop",
  down: "arrow-down",
  minus: "minus",
  plus: "plus",
  previous: "skip-previous",
  playPause: "play-pause",
  next: "skip-next",
  link: "chevron-right",
  back: "arrow-left",
  external: "open-in-new",
};

// Every icon name used above, for bundling and validation at build time.
export var ALL_DEFAULT_ICONS: string[] = (function () {
  var names: string[] = [];
  function add(v: unknown) {
    if (typeof v === "string") names.push(v);
    else if (Array.isArray(v)) v.forEach(add);
    else if (v && typeof v === "object") for (var k in v) add((v as Record<string, unknown>)[k]);
  }
  [BINARY_SENSOR, SENSOR, COVER, WEATHER, TOGGLE, DOMAIN, OTHER, UI_ICONS].forEach(add);
  return names.filter(function (n, i) { return names.indexOf(n) === i; });
})();
