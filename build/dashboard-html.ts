// Build-time compiler: dashboard.html → raw config object.
// The result goes through normalize() (build/normalize.ts) for validation and defaults.
//
//   <dashboard title="Home" language="en" server="https://…" columns="4">
//     <view title="Home" icon="🏠" path="home">
//       <clock width="2" height="2" />
//       <heading>Living room</heading>
//       <light entity="light.kitchen" name="Kitchen" />
//       <column> <sensor entity="sensor.a" /> <sensor entity="sensor.b" /> </column>
//       <entities title="Lights"> <item entity="light.a" /> <item entity="light.b" name="B" /> </entities>
//       <button entity="scene.movie_night">Movie night</button>
//       <action service="light.turn_off" data-entity_id="all">All lights off</action>
//       <card width="2"><b>Inside</b> {{ sensor.temperature }}</card>
//     </view>
//   </dashboard>
//
// htmlparser2 is used instead of a spec HTML parser because it honours self-closing custom tags
// (<light … />); a browser-style parser would silently nest every following widget inside them.
import { parseDocument } from "htmlparser2";
import { isTag, isText, type ChildNode, type Element, type ParentNode } from "domhandler";
import { WIDGET_TYPES, isWidgetType, type WidgetType } from "../src/widget-types.ts";
import { THEME_VARS } from "../src/themes.ts";
import type { RawNode, WidgetOptions } from "../src/types.ts";

// Tag → widget type. Everything in WIDGET_TYPES is a tag of the same name, plus layout tags.
const LAYOUT_TAGS: Record<string, "row" | "column" | undefined> = { row: "row", column: "column" };

/** For each widget tag, the WidgetOptions fields an attribute may set (checked at compile time). */
type WidgetFields = { [T in WidgetType]: readonly (keyof WidgetOptions[T] & string)[] };

// Leaf widgets whose text content means something, and the field it goes to.
const TEXT_FIELD: Record<string, string | undefined> = {
  heading: "text", button: "label", action: "label",
} satisfies { [T in WidgetType]?: keyof WidgetOptions[T] };

const NUMBER_ATTRS = ["width", "height", "columns", "digits", "step", "count"];

// Allowed attributes per tag, so typos (widht="2") fail the build instead of being ignored.
// "data" also allows data-* attributes.
const COMMON = ["name", "icon", "header", "width", "height", "if"] as const;
const ENTITY = [...COMMON, "entity"] as const;
const WIDGET_ATTRS = {
  entity: ENTITY, toggle: ENTITY, cover: ENTITY, lock: ENTITY, media: ENTITY, sun: ENTITY,
  weather: [...ENTITY, "forecast", "count"],
  forecast: [...ENTITY, "forecast", "count"],
  light: [...ENTITY, "slider"],
  sensor: [...ENTITY, "digits"],
  climate: [...ENTITY, "step"],
  button: [...ENTITY, "service", "label", "data"],
  action: [...COMMON, "entity", "service", "label", "data"],
  link: [...COMMON, "to", "href", "entity"],
  entities: [...COMMON, "title"],
  heading: ["text", "if"],
  clock: [...COMMON, "seconds", "date"],
  card: [...COMMON, "digits"],
  // <row> and <column>
  stack: ["width", "height", "if"],
} as const satisfies WidgetFields;

const ALLOWED_ATTRS: Record<string, readonly string[] | undefined> = {
  ...WIDGET_ATTRS,
  stack: undefined, // not a tag: <row> and <column> are
  row: WIDGET_ATTRS.stack,
  column: WIDGET_ATTRS.stack,
  dashboard: ["title", "language", "time-format", "server", "columns", "theme", "light-theme", "dark-theme"],
  theme: ["name", "base", ...THEME_VARS],
  view: ["title", "icon", "path", "columns", "type", "domains", "subview", "back"],
  item: ["entity", "name", "icon"],
};
const BOOLEAN_ATTRS = ["seconds", "date", "slider", "header", "subview"];

export interface CompileOptions {
  /** Used to validate icon="mdi:…" attributes. */
  iconExists?: (name: string) => boolean;
}

/** raw: the dashboard for normalize() (build/normalize.ts); icons: every mdi icon name the file uses. */
export function compileDashboardHtml(source: string, fileName: string, options?: CompileOptions): { raw: RawNode; icons: string[] } {
  const iconExists = (options && options.iconExists) || (() => true);
  const icons: string[] = [];
  const doc = parseDocument(source, {
    recognizeSelfClosing: true,
    withStartIndices: true,
    withEndIndices: true,
    lowerCaseTags: true,
    lowerCaseAttributeNames: true,
  });

  const lineOf = (index: number | null) => source.slice(0, index || 0).split("\n").length;
  const failAt = (index: number | null, msg: string): never => {
    throw new Error(fileName + ":" + lineOf(index) + ": " + msg);
  };
  const fail = (node: ChildNode, msg: string): never => failAt(node.startIndex, msg);

  const elements = (node: ParentNode): Element[] => node.children.filter(isTag);
  const hasText = (c: ChildNode) => isText(c) && c.data.trim() !== "";
  const assertNoText = (node: ParentNode, what: string) => {
    for (const c of node.children) {
      if (isText(c) && c.data.trim()) {
        // Point at the text itself, not at the newline the text node starts with.
        const at = (c.startIndex || 0) + (c.data.length - c.data.replace(/^\s+/, "").length);
        failAt(at, "unexpected text " + JSON.stringify(c.data.trim().slice(0, 30)) + " " + what + ". Put free-form content inside <card>.");
      }
    }
  };
  const textOf = (node: Element) =>
    node.children
      .map((c) => (isText(c) ? c.data : isTag(c) ? fail(c, "<" + node.name + "> can only contain text") : ""))
      .join("")
      .replace(/\s+/g, " ")
      .trim();

  // Attribute value typing: known numeric/boolean attributes, data-* values auto-typed.
  function attrs(node: Element): RawNode {
    const out: RawNode & { data?: Record<string, unknown> } = {};
    const allowed = ALLOWED_ATTRS[node.name] || [];
    for (const [name, value] of Object.entries(node.attribs)) {
      const key = name.startsWith("data-") ? "data" : name;
      if (!allowed.includes(key)) {
        fail(node, "<" + node.name + "> has no attribute \"" + name + "\". Allowed: " + (allowed.join(", ") || "none") +
          (allowed.includes("data") ? ", data-*" : ""));
      }
      if (name === "data") {
        let parsed: unknown;
        try {
          parsed = JSON.parse(value);
        } catch (e) {
          fail(node, "data='…' must be JSON: " + (e as Error).message);
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) fail(node, "data='…' must be a JSON object, e.g. data='{\"brightness_pct\": 50}'");
        out.data = Object.assign(out.data || {}, parsed);
      } else if (name.startsWith("data-")) {
        out.data = out.data || {};
        out.data[name.slice(5)] = autoType(value);
      } else if (NUMBER_ATTRS.includes(name)) {
        if (!/^\d+(\.\d+)?$/.test(value)) fail(node, name + '="' + value + '" must be a number');
        out[name] = Number(value);
      } else if (name === "icon" && /^(mdi|hass):/.test(value)) {
        const icon = value.replace(/^hass:/, "mdi:").slice(4);
        if (!iconExists(icon)) fail(node, 'unknown icon "' + value + '". Browse icons at https://pictogrammers.com/library/mdi/');
        if (!icons.includes(icon)) icons.push(icon);
        out.icon = "mdi:" + icon;
      } else if (BOOLEAN_ATTRS.includes(name)) {
        // <clock seconds> → true, date="false" → false
        if (value !== "" && value !== "true" && value !== "false") fail(node, name + '="' + value + '" must be true or false');
        out[name] = value !== "false";
      } else {
        out[name] = value;
      }
    }
    return out;
  }

  function widget(node: Element): RawNode {
    const tag = node.name;
    const base: RawNode = { __line: lineOf(node.startIndex) };

    const direction = LAYOUT_TAGS[tag];
    if (direction) {
      assertNoText(node, "in <" + tag + ">");
      return Object.assign(base, attrs(node), { type: "stack", direction, widgets: elements(node).map(widget) });
    }
    if (tag === "card") {
      // Inner HTML is copied verbatim from the source (only {{ }} bindings are processed later).
      const first = node.children[0];
      const last = node.children[node.children.length - 1];
      const html = first && last ? source.slice(first.startIndex || 0, (last.endIndex || 0) + 1) : "";
      return Object.assign(base, attrs(node), { type: "card", html });
    }
    if (tag === "entities") {
      assertNoText(node, "in <entities>");
      const items = elements(node).map((item) => {
        if (item.name !== "item") fail(item, "<entities> can only contain <item entity=\"…\"> elements, not <" + item.name + ">");
        if (elements(item).length) fail(item, "<item> cannot contain other elements. Close it with /> or </item>.");
        return Object.assign({ __line: lineOf(item.startIndex) }, attrs(item));
      });
      return Object.assign(base, attrs(node), { type: "entities", entities: items });
    }
    if (isWidgetType(tag) && tag !== "stack") {
      const kid = elements(node)[0];
      if (kid) {
        fail(kid, "<" + tag + "> cannot contain <" + kid.name + ">. Did you forget to close <" + tag + "> (use /> or </" + tag + ">)?");
      }
      const out: RawNode = Object.assign(base, attrs(node), { type: tag });
      const textField = TEXT_FIELD[tag];
      if (textField) {
        const text = textOf(node);
        if (text) out[textField] = text;
      } else {
        assertNoText(node, "in <" + tag + ">");
      }
      return out;
    }
    const known = (WIDGET_TYPES as readonly string[]).filter((t) => t !== "stack").concat(Object.keys(LAYOUT_TAGS)).join(", ");
    return fail(node, "unknown tag <" + tag + ">. Known widget tags: " + known);
  }

  function view(node: Element): RawNode {
    assertNoText(node, "in <view>");
    const out: RawNode = Object.assign({ __line: lineOf(node.startIndex) }, attrs(node));
    if (typeof out.domains === "string") out.domains = out.domains.split(/[\s,]+/).filter(Boolean);
    const kids = elements(node);
    if (out.type === "auto") {
      if (kids[0]) fail(kids[0], "an auto view cannot contain widgets");
    } else {
      out.widgets = kids.map(widget);
    }
    return out;
  }

  // Root: exactly one <dashboard>.
  const roots = elements(doc);
  assertNoText(doc, "outside <dashboard>");
  const root = roots[0];
  if (roots.length !== 1 || !root || root.name !== "dashboard") {
    throw new Error(fileName + ": the file must contain exactly one <dashboard> element at the top level");
  }
  assertNoText(root, "in <dashboard>");
  const raw = attrs(root);
  // <theme> elements may sit anywhere directly under <dashboard>.
  raw.themes = elements(root)
    .filter((k) => k.name === "theme")
    .map((th) => {
      if (elements(th).length || th.children.some(hasText)) {
        fail(th, "<theme> takes attributes only. Close it with /> or </theme>.");
      }
      return Object.assign({ __line: lineOf(th.startIndex) }, attrs(th));
    });
  const kids = elements(root).filter((k) => k.name !== "theme");
  const viewKids = kids.filter((k) => k.name === "view");

  const odd = kids.find((k) => k.name !== "view");
  if (viewKids.length && odd) {
    fail(odd, "<dashboard> contains <view> elements, so <" + odd.name + "> must go inside a <view>");
  }
  // Widgets directly under <dashboard> form a single implicit view.
  raw.views = viewKids.length ? viewKids.map(view) : [{ title: raw.title || "Home", widgets: kids.map(widget) }];
  return { raw, icons };
}

function autoType(v: string): unknown {
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^[[{]/.test(v)) {
    try {
      return JSON.parse(v);
    } catch (e) {
      /* fall through: keep as string */
    }
  }
  return v;
}
