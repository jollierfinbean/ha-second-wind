import { t, hasKey, type MessageKey } from "./i18n.ts";
import type { HassEntity, TimeFormat } from "./types.ts";

var ON_STATES = ["on", "open", "unlocked", "playing", "home", "heat", "cool", "heat_cool", "auto", "dry", "fan_only"];

export function domainOf(id: string): string {
  var dot = id.indexOf(".");
  return dot === -1 ? id : id.slice(0, dot);
}

export function nameOf(s: HassEntity): string {
  return (s.attributes && s.attributes.friendly_name) || s.entity_id;
}

export function isOn(s: HassEntity): boolean {
  return ON_STATES.indexOf(s.state) !== -1;
}

export function translateState(state: string): string {
  var key = "state." + state;
  return hasKey(key) ? t(key) : state;
}

export function weatherText(state: string): string {
  var key = "weather." + state;
  return hasKey(key) ? t(key) : translateState(state);
}

export function formatNumber(v: string | number, digits?: number | null): string {
  var n = parseFloat(String(v));
  if (isNaN(n) || String(v).replace(/\s/g, "") === "") return String(v);
  if (digits != null) n = Math.round(n * Math.pow(10, digits)) / Math.pow(10, digits);
  return String(n).replace(".", t("number.decimal"));
}

// Binary sensor on/off wording by device class, like Home Assistant: [on, off] i18n keys.
var BINARY_STATES: Record<string, readonly [MessageKey, MessageKey] | undefined> = {
  door: ["bs.open", "bs.closed"], garage_door: ["bs.open", "bs.closed"], window: ["bs.open", "bs.closed"],
  opening: ["bs.open", "bs.closed"],
  motion: ["bs.detected", "bs.clear"], occupancy: ["bs.detected", "bs.clear"], gas: ["bs.detected", "bs.clear"],
  smoke: ["bs.detected", "bs.clear"], sound: ["bs.detected", "bs.clear"], vibration: ["bs.detected", "bs.clear"],
  carbon_monoxide: ["bs.detected", "bs.clear"], tamper: ["bs.detected", "bs.clear"],
  moisture: ["bs.wet", "bs.dry"],
  problem: ["bs.problem", "bs.ok"], safety: ["bs.unsafe", "bs.safe"],
  battery: ["bs.low", "bs.normal"],
  connectivity: ["bs.connected", "bs.disconnected"],
  presence: ["state.home", "state.not_home"],
  lock: ["state.unlocked", "state.locked"],
  running: ["bs.running", "bs.notRunning"],
};

// Scenes, buttons and timestamp sensors have an ISO datetime as their state.
var ISO_DATETIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

// Parsed by hand: Date.parse on old Safari does not accept every ISO 8601 form.
export function parseIso(v: string | null | undefined): Date | null {
  var m = ISO_DATETIME.exec(v || "");
  if (!m) return null;
  var g = m;
  // Groups 1–5 always match; seconds (6) and the zone (7) are optional.
  var n = function (i: number) { return +(g[i] || 0); };
  var zone = m[7];
  if (!zone) return new Date(n(1), n(2) - 1, n(3), n(4), n(5), n(6)); // local time
  var utc = Date.UTC(n(1), n(2) - 1, n(3), n(4), n(5), n(6));
  if (zone !== "Z") {
    var sign = zone.charAt(0) === "-" ? -1 : 1;
    var off = zone.slice(1).replace(":", "");
    utc -= sign * (+off.slice(0, 2) * 60 + +off.slice(2)) * 60000;
  }
  return new Date(utc);
}

export function formatDateTime(d: Date): string {
  var now = new Date();
  var sameDay = function (a: Date, b: Date) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  };
  var yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  var time = formatTime(d, false);
  if (sameDay(d, now)) return t("date.today", time);
  if (sameDay(d, yesterday)) return t("date.yesterday", time);
  return fillDate(t("date.short"), d) + " " + time;
}

export function formatState(s: HassEntity): string {
  var a = s.attributes || {};
  var d = domainOf(s.entity_id);
  var txt = a.unit_of_measurement ? formatNumber(s.state) + " " + a.unit_of_measurement : translateState(s.state);

  var binary = BINARY_STATES[a.device_class || ""];
  if (d === "binary_sensor" && binary && (s.state === "on" || s.state === "off")) {
    txt = t(binary[s.state === "on" ? 0 : 1]);
  }
  var when = parseIso(s.state);
  if (when && !isNaN(when.getTime())) txt = formatDateTime(when);

  if (d === "light" && s.state === "on" && a.brightness != null) txt += " · " + Math.round(a.brightness / 2.55) + " %";
  if (d === "climate" && a.current_temperature != null) {
    txt += " · " + formatNumber(a.current_temperature) + "° → " + (a.temperature != null ? formatNumber(a.temperature) : "–") + "°";
  }
  if (d === "cover" && a.current_position != null) txt += " · " + a.current_position + " %";
  if (d === "media_player" && a.media_title) txt += " · " + a.media_title;
  if (d === "weather") txt = weatherText(s.state) + (a.temperature != null ? " · " + formatNumber(a.temperature) + "°" : "");
  return txt;
}

function pad(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

var hour12 = false;

/** <dashboard time-format>: "12h" shows 3:05 PM, "24h" (the default) 15:05. */
export function setTimeFormat(format: TimeFormat) {
  hour12 = format === "12h";
}

function meridiem(d: Date): string {
  return t(d.getHours() < 12 ? "time.am" : "time.pm");
}

// No toLocaleString with a locale: old Androids have no Intl API.
export function formatTime(d: Date, seconds: boolean): string {
  var mmss = pad(d.getMinutes()) + (seconds ? ":" + pad(d.getSeconds()) : "");
  if (hour12) return (d.getHours() % 12 || 12) + ":" + mmss + " " + meridiem(d);
  return pad(d.getHours()) + ":" + mmss;
}

/** A whole hour, for the hourly forecast's narrow columns: "15:00", or "3 PM". */
export function formatHour(d: Date): string {
  return hour12 ? (d.getHours() % 12 || 12) + " " + meridiem(d) : formatTime(d, false);
}

export function formatDate(d: Date): string {
  return fillDate(t("date.format"), d);
}

function fillDate(pattern: string, d: Date): string {
  return pattern
    .replace("{weekday}", t("date.weekdays").split(",")[d.getDay()] || "")
    .replace("{month}", t("date.months").split(",")[d.getMonth()] || "")
    .replace("{monthNum}", String(d.getMonth() + 1))
    .replace("{day}", String(d.getDate()))
    .replace("{year}", String(d.getFullYear()));
}
