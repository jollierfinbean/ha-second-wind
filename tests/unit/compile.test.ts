// The dashboard compiler: the example dashboard's output, and the error message (with line
// number) for each kind of mistake.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDashboard } from "../../build/compile.ts";
import type { DashboardConfig } from "../../src/types.ts";

const anyIcon = { iconExists: () => true };

function compile(source: string): DashboardConfig {
  return compileDashboard(source, "test.html", anyIcon).config;
}

/** A dashboard with the given views and dashboard attributes. */
function dash(views: string, attrs = ""): string {
  return "<dashboard" + (attrs ? " " + attrs : "") + ">" + views + "</dashboard>";
}

describe("dashboard.html", () => {
  it("compiles to the expected config", () => {
    const source = readFileSync(new URL("../../dashboard.html", import.meta.url), "utf8");
    const { config, icons } = compileDashboard(source, "dashboard.html", anyIcon);
    expect(config).toMatchSnapshot();
    expect(icons).toMatchSnapshot();
  });
});

describe("valid dashboards", () => {
  it("fills in defaults", () => {
    const config = compile(dash('<view title="A"><light entity="light.a" /></view>'));
    expect(config).toMatchObject({ title: "Home Assistant", language: "en", timeFormat: "24h", theme: "dark", server: null, columns: null });
    expect(config.views[0]).toMatchObject({ title: "A", path: "0", type: "widgets", subview: false });
    expect(config.views[0].widgets).toEqual([{ type: "light", entity: "light.a", width: 1, height: 1 }]);
  });

  it("picks the widget type from the entity's domain", () => {
    const config = compile(dash('<view><entity entity="switch.a" /><entity entity="sensor.b" /></view>'));
    expect(config.views[0].widgets.map((w) => w.type)).toEqual(["entity", "entity"]);
  });

  it("links subviews back to the views that link to them", () => {
    const config = compile(
      dash(
        '<view title="Home" path="home"><link to="room" /></view>' +
          '<view title="Other" path="other"><link to="room" /></view>' +
          '<view title="Room" path="room" subview />',
      ),
    );
    const room = config.views[2]!;
    expect(room.backlinks).toEqual(["home", "other"]);
    // A link without a name or icon takes the target view's.
    expect(config.views[0].widgets[0]).toMatchObject({ type: "link", to: "room", name: "Room" });
  });

  it("compiles {{ }} templates in cards to bindings", () => {
    const card = compile(dash('<view><card><b>{{ sensor.t }}</b> {{ sun.sun.next_rising }}</card></view>')).views[0].widgets[0];
    expect(card).toMatchObject({ type: "card", bindings: ["sensor.t", "sun.sun"] });
    expect(card && "html" in card && card.html).toBe(
      '<b><span data-bind="sensor.t"></span></b> <span data-bind="sun.sun.next_rising"></span>',
    );
  });

  it("compiles if= on widgets, headings, rows and their children", () => {
    const config = compile(dash(
      '<view><heading if="lock.a == unlocked">Open</heading>' +
      '<row if="sensor.t < 0"><light entity="light.a" if="light.a" /><light entity="light.b" /></row></view>',
    ));
    const [heading, row] = config.views[0].widgets;
    expect(heading).toMatchObject({ type: "heading", if: [[{ entity: "lock.a", attribute: null, op: "==", values: ["unlocked"] }]] });
    expect(row).toMatchObject({ type: "stack", if: [[{ entity: "sensor.t", op: "<", value: 0 }]] });
    expect(row?.type === "stack" && row.widgets.map((w) => w.if)).toEqual([[[{ entity: "light.a", attribute: null, op: "==", values: ["on"] }]], undefined]);
  });

  it("compiles header=\"false\" on a card", () => {
    const [hidden, shown] = compile(dash('<view><forecast entity="weather.x" header="false" /><forecast entity="weather.x" /></view>')).views[0].widgets;
    expect(hidden).toMatchObject({ type: "forecast", header: false });
    expect(shown).not.toHaveProperty("header");
  });

  it("accepts custom themes", () => {
    const config = compile(dash('<theme name="mine" base="light" accent="#ff8800" icon-size="32px" /><view />', 'theme="mine"'));
    expect(config.theme).toBe("mine");
    expect(config.themes.mine).toEqual({ base: "light", vars: { accent: "#ff8800", "icon-size": "32px" } });
  });
});

describe("errors", () => {
  // [what, source, message]. Each source is one line, so errors on widgets are on line 1.
  const cases: [string, string, string][] = [
    ["misspelled attribute", dash('<view title="A"><light entity="light.x" widht="2" /></view>'),
      'test.html:1: <light> has no attribute "widht". Allowed: name, icon, header, width, height, if, entity, slider'],
    ["bad time format", dash('<view />', 'time-format="12"'), 'test.html → <dashboard>: time-format must be 24h or 12h, not "12"'],
    ["bad condition", dash('<view title="A"><light entity="light.x" if="lock.door = open" /></view>'),
      'test.html:1: if="lock.door = open": unknown operator "=". Use ==, !=, <, >, <= or >='],
    ["empty condition", dash('<view title="A"><heading if="">Hi</heading></view>'), 'test.html:1: if="": is empty'],
    ["bad entity id", dash('<view title="A"><light entity="Light.X" /></view>'), 'test.html:1: invalid entity id "Light.X"'],
    ["link to a missing view", dash('<view title="A"><link to="nope" /></view>'),
      'test.html:1: <link to="nope">: no view has path "nope". View paths: 0'],
    ["duplicate view path", dash('<view title="A" path="a"/><view title="B" path="a"/>'),
      'test.html:1: view path "a" is already used by another view'],
    ["only subviews", dash('<view title="A" subview/>'), "test.html → <dashboard>: at least one view must not be a subview"],
    ["back on a normal view", dash('<view title="A" path="a" back="a"/>'), "test.html:1: back=\"…\" only works on a subview"],
    ["forecast for a non-weather entity", dash('<view title="A"><weather entity="sensor.w" forecast="daily" /></view>'),
      "test.html:1: a forecast needs a weather.* entity, not 'sensor.w'"],
    ["unknown forecast type", dash('<view title="A"><weather entity="weather.w" forecast="weekly" /></view>'),
      "test.html:1: forecast must be one of: auto, daily, hourly, twice_daily"],
    ["forecast count too big", dash('<view title="A"><forecast entity="weather.w" count="99" /></view>'),
      "test.html:1: count must be a whole number from 1 to 48"],
    ["digits too big", dash('<view title="A"><sensor entity="sensor.x" digits="9" /></view>'),
      "test.html:1: digits must be a whole number from 0 to 6"],
    ["bad template", dash('<view title="A"><card>{{ bad expr }}</card></view>'),
      "test.html:1: invalid template {{ bad expr }}. Use {{ domain.entity }} or {{ domain.entity.attribute }}"],
    ["unknown theme", dash('<view title="A"/>', 'theme="neon"'),
      'test.html → <dashboard>: unknown theme "neon". Use dark, light, black, auto, sun or a <theme name="…">'],
    ["reserved theme name", dash('<theme name="dark" /><view title="A"/>'), 'test.html:1: theme name "dark" is reserved'],
    ["unknown theme base", dash('<theme name="x" base="pink" /><view title="A"/>'),
      'test.html:1: base must be dark, light or black, not "pink"'],
    ["CSS injection in a theme", dash('<theme name="x" accent="red;}" /><view title="A"/>'),
      'test.html:1: accent="red;}" is not a valid CSS value'],
    ["unknown language", dash('<view title="A"/>', 'language="sv"'), 'test.html → <dashboard>: language must be one of en, fi, not "sv"'],
    ["javascript: link", dash('<view title="A"><link href="javascript:alert(1)" /></view>'),
      "test.html:1: href must start with http://, https://, / or #"],
    ["empty row", dash('<view title="A"><row></row></view>'), "test.html:1: 'stack' needs a non-empty 'widgets' list"],
    ["action without a service", dash('<view title="A"><action>x</action></view>'), "test.html:1: 'action' needs a 'service'"],
    ["domains on a widget view", dash('<view title="A" type="auto" domains="light"/><view title="B" domains="x"/>'),
      "test.html:1: 'domains' only works with type=\"auto\""],
  ];

  it.each(cases)("%s", (_, source, message) => {
    expect(() => compile(source)).toThrow(message);
  });

  it("reports the line of the widget", () => {
    const source = '<dashboard>\n  <view title="A">\n    <light entity="light.a" />\n    <light entity="light.b" widht="2" />\n  </view>\n</dashboard>\n';
    expect(() => compile(source)).toThrow(/^test\.html:4: <light> has no attribute "widht"/);
  });

  it("rejects unknown icons", () => {
    const source = dash('<view><light entity="light.a" icon="mdi:no-such-icon" /></view>');
    expect(() => compileDashboard(source, "test.html", { iconExists: (n) => n !== "no-such-icon" })).toThrow(/no-such-icon/);
  });

  it("rejects unknown tags", () => {
    expect(() => compile(dash('<view><lamp entity="light.a" /></view>'))).toThrow(/lamp/);
  });
});
