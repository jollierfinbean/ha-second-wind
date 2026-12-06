import { el, clear } from "../dom.ts";
import { domainOf, nameOf } from "../format.ts";
import { createWidget, type Widget, type WidgetContext } from "../widgets/index.ts";
import { t } from "../i18n.ts";
import { widgetTypeFor } from "../widget-types.ts";
import type { HassEntity, ViewConfig } from "../types.ts";

var DOMAIN_ORDER = ["light", "switch", "fan", "cover", "climate", "lock", "media_player", "scene", "script",
  "automation", "input_boolean", "button", "sensor", "binary_sensor", "person", "device_tracker", "weather"];

/**
 * "type: auto" view: every entity grouped by domain, with search and a domain filter.
 * view.domains optionally limits which domains are shown.
 */
export function createBrowserView(view: ViewConfig, ctx: WidgetContext): Widget {
  var root = el("div", "browser");
  var toolbar = el("div", "toolbar");
  var search = el("input");
  search.type = "search";
  search.placeholder = t("browser.search");
  var select = el("select");
  toolbar.appendChild(search);
  toolbar.appendChild(select);
  var content = el("div");
  root.appendChild(toolbar);
  root.appendChild(content);

  var widgets = new Map<string, Widget>(); // entity_id -> widget
  var allowed = view.domains;

  function included(id: string): boolean {
    return !allowed || allowed.indexOf(domainOf(id)) !== -1;
  }

  function matches(s: HassEntity): boolean {
    var q = search.value.trim().toLowerCase();
    var dom = select.value;
    if (dom && domainOf(s.entity_id) !== dom) return false;
    if (q && s.entity_id.toLowerCase().indexOf(q) === -1 && nameOf(s).toLowerCase().indexOf(q) === -1) return false;
    return true;
  }

  function rebuildDomainFilter() {
    var cur = select.value;
    var seen: Record<string, true> = {};
    ctx.allStates().forEach(function (s) {
      if (included(s.entity_id)) seen[domainOf(s.entity_id)] = true;
    });
    var domains = Object.keys(seen).sort();
    clear(select);
    var all = el("option", null, t("browser.allDomains"));
    all.value = "";
    select.appendChild(all);
    domains.forEach(function (d) {
      var o = el("option", null, d);
      o.value = d;
      select.appendChild(o);
    });
    select.value = domains.indexOf(cur) !== -1 ? cur : "";
  }

  function destroyWidgets() {
    widgets.forEach(function (w) { if (w.destroy) w.destroy(); });
    widgets.clear();
  }

  function render() {
    clear(content);
    destroyWidgets();

    var groups: Record<string, HassEntity[]> = {};
    ctx.allStates().forEach(function (s) {
      if (!included(s.entity_id) || !matches(s)) return;
      var d = domainOf(s.entity_id);
      (groups[d] = groups[d] || []).push(s);
    });

    var rank = function (d: string) { var i = DOMAIN_ORDER.indexOf(d); return i < 0 ? 999 : i; };
    var domains = Object.keys(groups).sort(function (a, b) {
      return rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0);
    });

    if (!domains.length) {
      content.appendChild(el("div", "empty", ctx.allStates().size ? t("browser.noMatches") : t("browser.loading")));
      return;
    }

    var frag = document.createDocumentFragment();
    domains.forEach(function (d) {
      var group = groups[d] || [];
      frag.appendChild(el("h3", null, d + " (" + group.length + ")"));
      var grid = el("div", "grid");
      group
        .sort(function (a, b) { return nameOf(a).localeCompare(nameOf(b)); })
        .forEach(function (s) {
          var w = createWidget({ type: widgetTypeFor(s.entity_id), entity: s.entity_id }, ctx);
          widgets.set(s.entity_id, w);
          grid.appendChild(w.el);
        });
      frag.appendChild(grid);
    });
    content.appendChild(frag);
    ctx.layout(content);
  }

  var searchTimer: ReturnType<typeof setTimeout> | undefined;
  search.oninput = function () { clearTimeout(searchTimer); searchTimer = setTimeout(render, 150); };
  select.onchange = render;

  return {
    el: root,
    entities: "*",
    update(changedId?: string | null) {
      if (!changedId) {
        rebuildDomainFilter();
        render();
        return;
      }
      var w = widgets.get(changedId);
      var s = ctx.getState(changedId);
      if (w && s) w.update();
      else if ((w && !s) || (!w && s && included(changedId) && matches(s))) {
        // Entity was added or removed → re-render.
        rebuildDomainFilter();
        render();
      }
    },
    destroy() {
      clearTimeout(searchTimer);
      destroyWidgets();
    },
  };
}
