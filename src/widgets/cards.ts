// Cards that are not a single entity's state: lists, headings, the clock, actions, links,
// free-form HTML and the error card.
import { el } from "../dom.ts";
import { t } from "../i18n.ts";
import { domainOf, nameOf, isOn, formatState, formatNumber, formatTime, formatDate } from "../format.ts";
import { DOMAIN_WIDGET } from "../widget-types.ts";
import { fitText } from "../layout.ts";
import { setIcon, entityIcon } from "../icons.ts";
import { UI_ICONS } from "../icon-defaults.ts";
import {
  PRESS_SERVICE, addButton, clickable, entityWidget, frame, runAction, setBig, type CardOptions, type Cfg, type Frame, type Widget, type WidgetContext,
} from "./base.ts";

// Several entities listed in one card.
export function entitiesWidget(cfg: Cfg<"entities">, ctx: WidgetContext): Widget {
  var f = frame(cfg, "list");
  setIcon(f.icon, cfg.icon);
  f.name.textContent = cfg.title || cfg.name || "";
  if (!cfg.title && !cfg.name) f.card.removeChild(f.head);
  f.card.removeChild(f.actions); // no bottom row

  var items = cfg.entities;
  var rows = items.map(function (item) {
    var row = el("div", "list-row d-" + domainOf(item.entity));
    var icon = el("span", "icon badge small");
    var name = el("span", "name");
    var state = el("span", "state");
    row.appendChild(icon);
    row.appendChild(name);
    row.appendChild(state);
    var d = domainOf(item.entity);
    var toggleable = DOMAIN_WIDGET[d] === "toggle" || d === "light";
    var pressable = !!PRESS_SERVICE[d];
    if (toggleable || pressable) {
      row.className += " clickable";
      row.onclick = function () { runAction(item, ctx); };
    }
    f.body.appendChild(row);
    return { item, row, icon, name, state, baseClass: row.className };
  });

  return {
    el: f.card,
    entities: items.map(function (i) { return i.entity; }),
    update() {
      rows.forEach(function (r) {
        var s = ctx.getState(r.item.entity);
        var icon = entityIcon(r.item.entity, s, r.item.icon);
        setIcon(r.icon, icon[0], icon[1]);
        r.name.textContent = r.item.name || (s ? nameOf(s) : r.item.entity);
        r.state.textContent = s ? formatState(s) : t("w.notFound");
        r.row.className = r.baseClass + (s && isOn(s) ? " on" : "") + (s ? "" : " missing");
      });
    },
  };
}

export function headingWidget(cfg: Cfg<"heading">): Widget {
  var h = el("div", "widget-heading", cfg.text || "");
  h.setAttribute("data-w", "full");
  return { el: h, entities: [], update() {} };
}

export function clockWidget(cfg: Cfg<"clock">): Widget {
  var f = frame(cfg, "clock");
  f.card.removeChild(f.head);
  f.card.removeChild(f.actions);
  var time = el("div", "big");
  var date = el("div", "details");
  f.body.appendChild(time);
  if (cfg.date !== false) f.body.appendChild(date);

  function tick() {
    var now = new Date();
    setBig(time, formatTime(now, !!cfg.seconds));
    date.textContent = formatDate(now);
  }
  var timer = setInterval(tick, 1000);
  return {
    el: f.card,
    entities: [],
    update: tick,
    destroy() { clearInterval(timer); },
  };
}

// A plain button without an entity (e.g. service: light.turn_off + data).
export function actionWidget(cfg: Cfg<"action">, ctx: WidgetContext): Widget {
  var f = frame(cfg);
  setIcon(f.icon, cfg.icon || "mdi:" + UI_ICONS.action);
  f.name.textContent = cfg.name || cfg.service || t("w.action");
  addButton(f, cfg.label || t("w.run"));
  clickable(f, function () { runAction(cfg, ctx); });
  return { el: f.card, entities: cfg.entity ? [cfg.entity] : [], update() {} };
}

// <link to="view path"> opens another view (usually a subview); <link href="…"> opens a URL.
// With entity="…" the card also shows that entity's state, e.g. a room's temperature.
export function linkWidget(cfg: Cfg<"link">, ctx: WidgetContext): Widget {
  function go() {
    if (cfg.href) location.href = cfg.href;
    else location.hash = "#" + encodeURIComponent(cfg.to || "");
  }
  function chevron(f: Frame) {
    var c = el("span", "icon link-chevron");
    setIcon(c, "mdi:" + (cfg.href && !/^#/.test(cfg.href) ? UI_ICONS.external : UI_ICONS.link));
    f.headActions.appendChild(c);
    f.baseClass += " link-card";
    clickable(f, go);
  }
  var entity = cfg.entity;
  if (entity) {
    return entityWidget({ entity: entity, name: cfg.name, icon: cfg.icon, width: cfg.width, height: cfg.height }, ctx, function (f) {
      chevron(f);
      return null;
    });
  }
  var f = frame(cfg);
  setIcon(f.icon, cfg.icon || "mdi:" + UI_ICONS.link);
  f.name.textContent = cfg.name || cfg.href || cfg.to || "";
  chevron(f);
  f.card.className = f.baseClass;
  return { el: f.card, entities: [], update() {} };
}

export function errorWidget(cfg: CardOptions, message: string): Widget {
  var f = frame(cfg, "error");
  setIcon(f.icon, "mdi:" + UI_ICONS.error);
  f.name.textContent = cfg.name || cfg.entity || cfg.type || t("w.error");
  f.state.textContent = message;
  return { el: f.card, entities: [], update() {} };
}

// Free-form HTML from the dashboard author. {{ }} bindings were compiled to
// <span data-bind="entity[.attribute]"> at build time and are filled via textContent.
export function cardWidget(cfg: Cfg<"card">, ctx: WidgetContext): Widget {
  var f = frame(cfg, "html-card");
  f.card.removeChild(f.actions); // no bottom row
  if (cfg.name || cfg.icon) {
    setIcon(f.icon, cfg.icon);
    f.name.textContent = cfg.name || "";
  } else {
    f.card.removeChild(f.head);
  }
  f.body.innerHTML = cfg.html;

  var spans = f.body.querySelectorAll("[data-bind]");
  var binds: { node: Element; entity: string; attr: string | null }[] = [];
  for (var i = 0; i < spans.length; i++) {
    var parts = (spans[i].getAttribute("data-bind") || "").split(".");
    binds.push({ node: spans[i], entity: parts[0] + "." + parts[1], attr: parts[2] || null });
  }

  return {
    el: f.card,
    entities: cfg.bindings,
    update() {
      binds.forEach(function (b) {
        var s = ctx.getState(b.entity);
        var text: string;
        if (!s) text = "–";
        else if (b.attr) text = s.attributes[b.attr] != null ? String(s.attributes[b.attr]) : "–";
        else if (cfg.digits != null && !isNaN(parseFloat(s.state))) {
          // <card digits="1"> rounds numeric states in bindings.
          var unit = s.attributes.unit_of_measurement;
          text = formatNumber(s.state, cfg.digits) + (unit ? " " + unit : "");
        } else text = formatState(s);
        if (b.node.textContent !== text) b.node.textContent = text;
      });
      var bigs = f.body.querySelectorAll<HTMLElement>(".big");
      for (var j = 0; j < bigs.length; j++) fitText(bigs[j]);
    },
  };
}

