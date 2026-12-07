// Widget types: FACTORIES maps each type (the dashboard.html tag) to the function that builds it.
// To add a type, see "Adding a widget type" in docs/development.md.
import { each, el } from "../dom.ts";
import type { WidgetType } from "../widget-types.ts";
import { ROW_HEIGHT, GAP, fitText } from "../layout.ts";
import { conditionEntities, evaluateCondition } from "../condition.ts";
import type { Condition, WidgetConfig } from "../types.ts";
import { entityWidget, sized, type Cfg, watches, type Widget, type WidgetContext } from "./base.ts";
import {
  buttonSetup, climateSetup, coverSetup, lightSetup, lockSetup, mediaSetup, sensorWidget, toggleSetup,
} from "./entity.ts";
import { forecastWidget, sunWidget, weatherWidget } from "./weather.ts";
import {
  actionWidget, cardWidget, clockWidget, entitiesWidget, errorWidget, headingWidget, linkWidget,
} from "./cards.ts";

export { watches, type Widget, type WidgetContext } from "./base.ts";

/** Builds a widget from a config validated at build time (or made by the auto view). */
export function createWidget(cfg: WidgetConfig, ctx: WidgetContext): Widget {
  var w: Widget | null = null;
  try {
    w = build(cfg, ctx);
    w.update();
    return cfg.if ? conditional(w, cfg.if, ctx) : w;
  } catch (e) {
    console.error(e);
    // update() may have subscribed already (forecasts): release it with the failed widget.
    if (w && w.destroy) w.destroy();
    return errorWidget(cfg, (e as Error).message);
  }
}

// if="…": hidden (display: none) while the condition is false. The widget keeps updating while
// hidden, so it is current when it appears. Grid and flexbox leave hidden items out, so the
// cards after it move up; no relayout needed.
function conditional(w: Widget, cond: Condition, ctx: WidgetContext): Widget {
  var ids = conditionEntities(cond);
  var visible: boolean | null = null;
  function check() {
    var now = evaluateCondition(cond, function (id) { return ctx.getState(id); });
    if (now === visible) return;
    visible = now;
    w.el.style.display = now ? "" : "none";
    // Text could not be fitted while hidden (no width).
    if (now) each(w.el.querySelectorAll<HTMLElement>(".big"), fitText);
  }
  check();

  var entities: string[] | "*" = w.entities;
  if (entities !== "*") {
    var list = entities.slice();
    ids.forEach(function (id) { if (list.indexOf(id) === -1) list.push(id); });
    entities = list;
  }
  var wrapped: Widget = {
    el: w.el,
    entities: entities,
    update(changedId) {
      if (!changedId || watches(w, changedId)) w.update(changedId);
      if (!changedId || ids.indexOf(changedId) !== -1) check();
    },
  };
  if (w.destroy) wrapped.destroy = function () { if (w.destroy) w.destroy(); };
  return wrapped;
}

// Row or column of child widgets sharing one grid area.
function stackWidget(cfg: Cfg<"stack">, ctx: WidgetContext): Widget {
  var row = cfg.direction === "row";
  var box = el("div", "stack " + (row ? "row" : "column"));
  sized(box, cfg);
  var children = cfg.widgets.map(function (c) {
    var w = createWidget(c, ctx);
    var h = c.height || 1;
    // Inside a stack the child's own size becomes its share: width in a row, height in a column.
    if (row) {
      w.el.style.webkitFlex = (c.width || 1) + " 1 0px";
      w.el.style.flex = (c.width || 1) + " 1 0px";
    } else {
      w.el.style.minHeight = h * ROW_HEIGHT + (h - 1) * GAP + "px";
      w.el.style.webkitFlex = h + " 1 auto";
      w.el.style.flex = h + " 1 auto";
    }
    box.appendChild(w.el);
    return w;
  });

  var entities: string[] = [];
  children.forEach(function (w) {
    (w.entities === "*" ? [] : w.entities).forEach(function (id) {
      if (entities.indexOf(id) === -1) entities.push(id);
    });
  });

  return {
    el: box,
    entities: entities,
    update(changedId) {
      children.forEach(function (w) {
        if (!changedId || watches(w, changedId)) w.update(changedId);
      });
    },
    destroy() {
      children.forEach(function (w) { if (w.destroy) w.destroy(); });
    },
  };
}

type Factory<K extends WidgetType> = (cfg: Cfg<K>, ctx: WidgetContext) => Widget;

var FACTORIES: { [K in WidgetType]: Factory<K> } = {
  entity: function (cfg, ctx) { return entityWidget(cfg, ctx); },
  toggle: function (cfg, ctx) { return entityWidget(cfg, ctx, toggleSetup); },
  light: function (cfg, ctx) { return entityWidget(cfg, ctx, lightSetup); },
  button: function (cfg, ctx) { return entityWidget(cfg, ctx, buttonSetup); },
  cover: function (cfg, ctx) { return entityWidget(cfg, ctx, coverSetup); },
  lock: function (cfg, ctx) { return entityWidget(cfg, ctx, lockSetup); },
  climate: function (cfg, ctx) { return entityWidget(cfg, ctx, climateSetup); },
  media: function (cfg, ctx) { return entityWidget(cfg, ctx, mediaSetup); },
  sensor: sensorWidget,
  weather: weatherWidget,
  sun: sunWidget,
  forecast: forecastWidget,
  link: linkWidget,
  entities: entitiesWidget,
  heading: headingWidget,
  clock: clockWidget,
  action: actionWidget,
  stack: stackWidget,
  card: cardWidget,
};

// K ties the config to its factory, so each factory gets exactly its own config type.
function build<K extends WidgetType>(cfg: Cfg<K>, ctx: WidgetContext): Widget {
  var factory: Factory<K> = FACTORIES[cfg.type];
  return factory(cfg, ctx);
}
