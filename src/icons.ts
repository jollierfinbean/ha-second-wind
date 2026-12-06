// Icon rendering: "mdi:<name>" → inline SVG, anything else (emoji, text) → plain text.
//
// Icons known at build time (dashboard.html + defaults in icon-defaults.js) come bundled in
// virtual:dashboard. Others – typically icons customized in Home Assistant, which only show up
// in entity attributes at runtime – are loaded on demand from mdi/<shard>.json, which the build
// writes next to index.html (see icon-shards.ts).
import dashboard from "virtual:dashboard";
import { getText } from "./dom.ts";
import { domainOf } from "./format.ts";
import { defaultIcon } from "./icon-defaults.ts";
import { iconKey, shardOf } from "./icon-shards.ts";
import type { HassEntity } from "./types.ts";

var SVG_NS = "http://www.w3.org/2000/svg" as const;
var paths = dashboard.icons;  // name -> SVG path data
var shards: Record<number, Record<string, unknown>> = {};   // shard number -> {key: path} once loaded
var pending: Record<number, (() => void)[] | undefined> = {}; // shard number -> callbacks while loading

function iconName(spec: string): string | null {
  // "hass:" is an old alias for "mdi:" that some integrations still use.
  var m = /^(?:mdi|hass):([a-z0-9-]+)$/.exec(spec || "");
  return m && m[1] ? m[1] : null;
}

function hasPath(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(paths, name);
}

// Calls done() once the icon's path is known (or known to be missing).
function load(name: string, done: () => void) {
  if (hasPath(name)) return done();
  var key = iconKey(name);
  var n = shardOf(key);
  function resolve() {
    var shard = shards[n];
    var d = shard ? shard[key] : undefined;
    if (typeof d === "string" && /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(d)) paths[name] = d;
    done();
  }
  if (shards[n]) return resolve();
  var waiting = pending[n];
  if (waiting) {
    waiting.push(resolve);
    return;
  }
  pending[n] = [resolve];
  getText("mdi/" + n + ".json")
    .then(function (text) {
      var parsed: unknown = JSON.parse(text);
      shards[n] = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    }, function () { shards[n] = {}; })
    .then(null, function () { shards[n] = {}; }) // invalid JSON
    .then(function () {
      var cbs = pending[n] || [];
      delete pending[n];
      cbs.forEach(function (cb) { cb(); });
    })
    .then(null, function (e: unknown) { console.error(e); });
}

function svg(path: string): SVGSVGElement {
  var s = document.createElementNS(SVG_NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("class", "mdi");
  var p = document.createElementNS(SVG_NS, "path");
  p.setAttribute("d", path);
  s.appendChild(p);
  return s;
}

/**
 * Render an icon into `node` (an .icon span). `spec` is "mdi:name", an emoji/text, or empty.
 * `fallback` (an mdi spec) is used if an mdi icon cannot be loaded. Re-rendering the same
 * spec is a no-op, so this is cheap to call on every state update.
 */
export function setIcon(node: Element, spec?: string | null, fallback?: string | null) {
  spec = spec || "";
  var wanted = spec;
  if (node.getAttribute("data-icon") === spec) return;
  node.setAttribute("data-icon", spec);

  var name = iconName(spec);
  if (!name) {
    // Emoji or plain text (or nothing).
    while (node.firstChild) node.removeChild(node.firstChild);
    node.textContent = spec;
    return;
  }
  var found = name;
  load(found, function () {
    if (node.getAttribute("data-icon") !== wanted) return; // changed meanwhile
    while (node.firstChild) node.removeChild(node.firstChild);
    var path = hasPath(found) ? paths[found] : undefined;
    if (path) node.appendChild(svg(path));
    else if (fallback && fallback !== wanted) {
      // Fallbacks are default icons, which are bundled, so this renders synchronously.
      node.removeAttribute("data-icon");
      setIcon(node, fallback);
      node.setAttribute("data-icon", wanted); // remember what was asked for
    }
  });
}

/**
 * The icon to show for an entity: the dashboard's icon, else the one set in Home Assistant,
 * else a default for the domain/device class/state. Returns [spec, fallback].
 */
export function entityIcon(entityId: string, s: HassEntity | undefined, configured?: string | null): [string, string] {
  var fallback = defaultIcon(domainOf(entityId), s);
  if (configured) return [configured, fallback];
  var custom = s && s.attributes && s.attributes.icon;
  return [custom || fallback, fallback];
}
