// @vitest-environment happy-dom
// The demo build's simulated Home Assistant (src/demo/): it has every entity the example
// dashboards show, and the real client (src/ha.ts) connects to it and controls it.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { compileDashboard } from "../../build/compile.ts";
import { HAConnection } from "../../src/ha.ts";
import { allStates } from "../../src/demo/home.ts";
import type { HassEntity } from "../../src/types.ts";

// What the demo build does (build/vite-plugin-dashboard.ts).
vi.mock("../../src/socket.ts", () => import("../../src/demo/socket.ts"));

// happy-dom replaces URL, so plain paths.
const ROOT = join(import.meta.dirname, "../..");
const EXAMPLES = ["dashboard.html", ...readdirSync(join(ROOT, "examples")).filter((f) => f.endsWith(".html")).map((f) => "examples/" + f)];

/** Every entity ID a compiled config refers to. */
function entitiesIn(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => entitiesIn(v, found));
  else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (key === "entity" && typeof v === "string") found.add(v);
      else if (key === "bindings" && Array.isArray(v)) v.forEach((id) => typeof id === "string" && found.add(id));
      else entitiesIn(v, found);
    }
  }
  return found;
}

describe("demo home", () => {
  it.each(EXAMPLES)("has every entity %s uses", (file) => {
    const source = readFileSync(join(ROOT, file), "utf8");
    const { config } = compileDashboard(source, file, { iconExists: () => true });
    const known = new Set(allStates().map((s) => s.entity_id));
    const missing = [...entitiesIn(config)].filter((id) => !known.has(id));
    expect(missing).toEqual([]);
  });
});

describe("demo socket", () => {
  let conn: HAConnection | null = null;
  afterEach(() => conn?.close());

  function connect() {
    const changes: HassEntity[] = [];
    let onReady: (states: HassEntity[]) => void = () => {};
    const ready = new Promise<HassEntity[]>((resolve) => (onReady = resolve));
    conn = new HAConnection({
      url: "https://demo.invalid",
      token: "demo",
      subs: [],
      onStatus: () => {},
      onReady,
      onStateChanged: (_id, s) => { if (s) changes.push(s); },
      onAuthInvalid: () => { throw new Error("demo refused the token"); },
    });
    conn.connect();
    return { conn, ready, changes };
  }

  it("sends the states, and a state_changed event after a service call", async () => {
    const { conn, ready, changes } = connect();
    const states = await ready;
    const before = states.find((s) => s.entity_id === "light.floor_lamp");
    expect(before?.state).toBe("off");

    await conn.callService("light", "turn_on", "light.floor_lamp", { brightness_pct: 50 });
    await vi.waitFor(() => expect(changes.find((s) => s.entity_id === "light.floor_lamp")).toBeDefined());
    expect(changes.find((s) => s.entity_id === "light.floor_lamp")).toMatchObject({ state: "on", attributes: { brightness: 127 } });
  });

  it("turns every light off for light.turn_off with entity_id: all", async () => {
    const { conn, ready } = connect();
    await ready;
    await conn.callService("light", "turn_off", null, { entity_id: "all" });
    expect(allStates().filter((s) => s.entity_id.startsWith("light.") && s.state === "on")).toEqual([]);
  });

  it("sends a forecast", async () => {
    const { conn, ready } = connect();
    await ready;
    const forecast = await new Promise<unknown[]>((resolve) => {
      conn.subscribe({ type: "weather/subscribe_forecast", entity_id: "weather.home", forecast_type: "daily" }, (e) => resolve(e.forecast || []));
    });
    expect(forecast).toHaveLength(7);
  });
});
