// @vitest-environment happy-dom
// State formatting and date parsing (by hand, for old Safari).
import { afterEach, describe, expect, it } from "vitest";
import {
  domainOf, formatDateTime, formatHour, formatNumber, formatState, formatTime, isOn, parseIso, setTimeFormat,
} from "../../src/format.ts";
import { setLanguage } from "../../src/i18n.ts";
import type { HassEntity } from "../../src/types.ts";

function entity(entity_id: string, state: string, attributes: HassEntity["attributes"] = {}): HassEntity {
  return { entity_id, state, attributes };
}

afterEach(() => {
  setLanguage("en");
  setTimeFormat("24h");
});

describe("parseIso", () => {
  it("parses UTC and offsets", () => {
    expect(parseIso("2026-12-06T13:30:00Z")?.toISOString()).toBe("2026-12-06T13:30:00.000Z");
    expect(parseIso("2026-12-06T13:30:00+02:00")?.toISOString()).toBe("2026-12-06T11:30:00.000Z");
    expect(parseIso("2026-12-06T13:30:00-0530")?.toISOString()).toBe("2026-12-06T19:00:00.000Z");
    expect(parseIso("2026-12-06T13:30:15.123456+00:00")?.toISOString()).toBe("2026-12-06T13:30:15.000Z");
    expect(parseIso("2026-12-06T13:30Z")?.toISOString()).toBe("2026-12-06T13:30:00.000Z");
  });

  it("reads a time without a zone as local time", () => {
    const d = parseIso("2026-12-06T13:30:00");
    expect([d?.getFullYear(), d?.getMonth(), d?.getDate(), d?.getHours(), d?.getMinutes()]).toEqual([2026, 11, 6, 13, 30]);
  });

  it("returns null for anything else", () => {
    for (const v of ["", null, undefined, "on", "2026-12-06", "21.5", "2026-12-06 13:30"]) expect(parseIso(v)).toBeNull();
  });
});

describe("formatNumber", () => {
  it("rounds to the given digits", () => {
    expect(formatNumber("21.456", 1)).toBe("21.5");
    expect(formatNumber(3, 2)).toBe("3");
    expect(formatNumber("21.456")).toBe("21.456");
  });

  it("leaves non-numbers alone", () => {
    expect(formatNumber("unavailable", 1)).toBe("unavailable");
    expect(formatNumber("", 1)).toBe("");
  });

  it("uses the language's decimal separator", () => {
    setLanguage("fi");
    expect(formatNumber("21.46", 1)).toBe("21,5");
  });
});

describe("formatState", () => {
  it("adds units and details", () => {
    expect(formatState(entity("sensor.t", "21.5", { unit_of_measurement: "°C" }))).toBe("21.5 °C");
    expect(formatState(entity("light.a", "on", { brightness: 128 }))).toBe("On · 50 %");
    expect(formatState(entity("cover.a", "open", { current_position: 70 }))).toBe("Open · 70 %");
    expect(formatState(entity("climate.a", "heat", { current_temperature: 21.5, temperature: 22 }))).toBe("Heat · 21.5° → 22°");
  });

  it("words binary sensors by device class", () => {
    expect(formatState(entity("binary_sensor.door", "on", { device_class: "door" }))).toBe("Open");
    expect(formatState(entity("binary_sensor.motion", "off", { device_class: "motion" }))).toBe("Clear");
  });

  it("translates states", () => {
    setLanguage("fi");
    expect(formatState(entity("switch.a", "off"))).toBe("Pois");
    expect(formatState(entity("weather.home", "rainy", { temperature: 3.4 }))).toBe("Sadetta · 3,4°");
  });

  it("shows unknown states as they are", () => {
    expect(formatState(entity("vacuum.a", "docked_somewhere"))).toBe("docked_somewhere");
  });
});

describe("helpers", () => {
  it("domainOf", () => {
    expect(domainOf("light.kitchen")).toBe("light");
    expect(domainOf("sun.sun")).toBe("sun");
    expect(domainOf("nodot")).toBe("nodot");
  });

  it("isOn", () => {
    expect(isOn(entity("light.a", "on"))).toBe(true);
    expect(isOn(entity("lock.a", "unlocked"))).toBe(true);
    expect(isOn(entity("lock.a", "locked"))).toBe(false);
  });

  it("formatTime pads", () => {
    expect(formatTime(new Date(2026, 0, 1, 7, 5, 9), false)).toBe("07:05");
    expect(formatTime(new Date(2026, 0, 1, 7, 5, 9), true)).toBe("07:05:09");
    expect(formatHour(new Date(2026, 0, 1, 15, 0))).toBe("15:00");
  });
});

describe("12-hour time", () => {
  const at = (h: number, m = 0, s = 0) => new Date(2026, 0, 1, h, m, s);

  it("shows 12 for midnight and noon, and AM/PM", () => {
    setTimeFormat("12h");
    expect(formatTime(at(0, 5), false)).toBe("12:05 AM");
    expect(formatTime(at(7, 5, 9), true)).toBe("7:05:09 AM");
    expect(formatTime(at(12, 30), false)).toBe("12:30 PM");
    expect(formatTime(at(23, 59), false)).toBe("11:59 PM");
  });

  it("gives whole hours for the hourly forecast", () => {
    setTimeFormat("12h");
    expect(formatHour(at(0))).toBe("12 AM");
    expect(formatHour(at(15))).toBe("3 PM");
  });

  it("is used in timestamps", () => {
    setTimeFormat("12h");
    const today = new Date();
    today.setHours(15, 5, 0, 0);
    expect(formatDateTime(today)).toBe("Today 3:05 PM");
  });

  it("uses the language's AM/PM", () => {
    setLanguage("fi");
    setTimeFormat("12h");
    expect(formatTime(at(15, 5), false)).toBe("3:05 ip.");
  });
});
