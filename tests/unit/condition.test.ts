// if="…" conditions: parsing at build time (build/condition.ts) and evaluating in the browser
// (src/condition.ts).
import { describe, expect, it } from "vitest";
import { parseCondition } from "../../build/condition.ts";
import { conditionEntities, evaluateCondition } from "../../src/condition.ts";
import type { HassEntity } from "../../src/types.ts";

describe("parseCondition", () => {
  it("reads a bare entity as == on", () => {
    expect(parseCondition("binary_sensor.washer")).toEqual([[{ entity: "binary_sensor.washer", attribute: null, op: "==", values: ["on"] }]]);
  });

  it("reads comparisons, lists, attributes and quoted values", () => {
    expect(parseCondition("lock.front_door != locked")).toEqual([[{ entity: "lock.front_door", attribute: null, op: "!=", values: ["locked"] }]]);
    expect(parseCondition("media_player.tv in playing, paused")).toEqual([[{ entity: "media_player.tv", attribute: null, op: "==", values: ["playing", "paused"] }]]);
    expect(parseCondition("media_player.tv not in off,standby")).toEqual([[{ entity: "media_player.tv", attribute: null, op: "!=", values: ["off", "standby"] }]]);
    expect(parseCondition("sensor.out < -15")).toEqual([[{ entity: "sensor.out", attribute: null, op: "<", value: -15 }]]);
    expect(parseCondition("climate.sauna.current_temperature>=60.5")).toEqual([[{ entity: "climate.sauna", attribute: "current_temperature", op: ">=", value: 60.5 }]]);
    expect(parseCondition("weather.home == 'partly cloudy'")).toEqual([[{ entity: "weather.home", attribute: null, op: "==", values: ["partly cloudy"] }]]);
  });

  it("groups and inside or", () => {
    const cond = parseCondition("lock.a == unlocked and sun.sun == below_horizon or binary_sensor.alarm");
    expect(cond.map((g) => g.map((c) => c.entity))).toEqual([["lock.a", "sun.sun"], ["binary_sensor.alarm"]]);
  });

  it.each([
    ["", "is empty"],
    ["   ", "is empty"],
    ["door == open", "expected an entity like binary_sensor.door"],
    ["lock.a = locked", 'unknown operator "="'],
    ["lock.a == ", "expected a value after =="],
    ["lock.a in", "expected a value after in"],
    ["lock.a in a,", "expected a value after ,"],
    ["lock.a not locked", 'expected "in" after "not"'],
    ["lock.a is locked", "expected ==, !=, <, >, <=, >=, in or not in after lock.a"],
    ["sensor.a < cold", "< needs a number"],
    ["sensor.a > ", "> needs a number"],
    ["lock.a == locked && lock.b", 'unexpected "&&"'],
    ["lock.a == locked, unlocked", 'use "in" for a list'],
    ["lock.a and", "expected an entity"],
    ['weather.a == "cloudy', 'missing closing "'],
  ])("rejects %j", (source, message) => {
    expect(() => parseCondition(source)).toThrow(message);
  });
});

describe("evaluateCondition", () => {
  const states: Record<string, HassEntity> = {
    "lock.front": { entity_id: "lock.front", state: "unlocked", attributes: {} },
    "sensor.out": { entity_id: "sensor.out", state: "-16.5", attributes: { unit_of_measurement: "°C" } },
    "sensor.broken": { entity_id: "sensor.broken", state: "unavailable", attributes: {} },
    "climate.sauna": { entity_id: "climate.sauna", state: "heat", attributes: { current_temperature: 62, hvac_action: "heating", preset: null } },
    "binary_sensor.washer": { entity_id: "binary_sensor.washer", state: "off", attributes: {} },
  };
  const is = (source: string) => evaluateCondition(parseCondition(source), (id) => states[id]);

  it("compares states as text", () => {
    expect(is("lock.front == unlocked")).toBe(true);
    expect(is("lock.front != unlocked")).toBe(false);
    expect(is("lock.front in locked, jammed")).toBe(false);
    expect(is("lock.front not in locked, jammed")).toBe(true);
    expect(is("binary_sensor.washer")).toBe(false);
  });

  it("compares numbers, and is false for states that are not numbers", () => {
    expect(is("sensor.out < -15")).toBe(true);
    expect(is("sensor.out >= -16.5")).toBe(true);
    expect(is("sensor.out > 0")).toBe(false);
    expect(is("sensor.broken < 100")).toBe(false);
    expect(is("sensor.broken > 100")).toBe(false);
  });

  it("reads attributes", () => {
    expect(is("climate.sauna.current_temperature >= 60")).toBe(true);
    expect(is("climate.sauna.current_temperature == 62")).toBe(true);
    expect(is("climate.sauna.hvac_action == heating")).toBe(true);
  });

  it("is false for a missing entity or attribute, whatever the operator", () => {
    expect(is("lock.missing != locked")).toBe(false);
    expect(is("climate.sauna.missing != x")).toBe(false);
    expect(is("climate.sauna.preset != x")).toBe(false);
  });

  it("combines with and / or", () => {
    expect(is("lock.front == unlocked and sensor.out > 0")).toBe(false);
    expect(is("lock.front == unlocked and sensor.out > 0 or binary_sensor.washer == off")).toBe(true);
  });

  it("lists the entities it reads", () => {
    expect(conditionEntities(parseCondition("lock.a == x and sensor.b.attr > 1 or lock.a == y"))).toEqual(["lock.a", "sensor.b"]);
  });
});
