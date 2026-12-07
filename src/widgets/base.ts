// Building blocks shared by the widget types: the Widget interface, the card frame and
// entity cards.
import { el } from "../dom.ts";
import { t } from "../i18n.ts";
import { domainOf, nameOf, isOn, formatState } from "../format.ts";
import type { WidgetType } from "../widget-types.ts";
import { fitText } from "../layout.ts";
import { setIcon, entityIcon } from "../icons.ts";
import type { EventOf, SubscribeCommand } from "../ha.ts";
import type { EntityOptions, HassEntity, ServiceData, WidgetConfigOf } from "../types.ts";

export interface Widget {
  el: HTMLElement;
  /** entity_ids whose changes trigger update(), or "*" for all. */
  entities: string[] | "*";
  /** changedId: the entity that changed, or null/undefined to refresh everything. */
  update(changedId?: string | null): void;
  /** Stop timers and subscriptions when the view goes away. */
  destroy?(): void;
}

/** What widgets may do; main.ts provides it. */
export interface WidgetContext {
  /** A subscription that survives reconnects. Returns unsubscribe(). */
  subscribe<C extends SubscribeCommand>(cmd: C, onEvent: (event: EventOf<C>) => void, onError?: (error: Error) => void): () => void;
  getState(id: string): HassEntity | undefined;
  allStates(): Map<string, HassEntity>;
  layout(container: HTMLElement): void;
  callService(domain: string, service: string, entityId?: string | null, data?: ServiceData): void;
}

export function watches(w: Widget, entityId: string): boolean {
  return w.entities === "*" || w.entities.indexOf(entityId) !== -1;
}

export var PRESS_SERVICE: Record<string, string | undefined> = { script: "turn_on", scene: "turn_on", button: "press", input_button: "press" };

// ---------- Shared card frame ----------

/** Size and card fields shared by every widget type. */
export interface CardOptions {
  type?: string;
  entity?: string;
  name?: string;
  header?: boolean;
  width?: number;
  height?: number;
}

// Size in grid cells, read by layout.ts. Taller cards get an h-N class that scales big text.
export function sized(node: HTMLElement, cfg: CardOptions): string {
  var h = cfg.height || 1;
  node.setAttribute("data-w", String(cfg.width || 1));
  node.setAttribute("data-h", String(h));
  return h > 1 ? " h-" + Math.min(h, 4) : "";
}

/*
 * Card layout:
 *   .head     [.badge icon] [.titles: .name / .state] [.head-actions, e.g. a switch]
 *   .body     widget content (slider, big value, list…)
 *   .actions  bottom row of buttons (hidden while empty)
 */
export interface Frame {
  card: HTMLDivElement;
  head: HTMLDivElement;
  icon: HTMLSpanElement;
  name: HTMLDivElement;
  state: HTMLDivElement;
  headActions: HTMLDivElement;
  body: HTMLDivElement;
  actions: HTMLDivElement;
  /** Classes the card always has; state classes (on, missing…) are added to it on update. */
  baseClass: string;
  /** Set by parts that need cleaning up (forecast subscriptions). */
  destroy?: () => void;
}

/** Fills an entity widget's own controls on every update. */
export type Fill = (s: HassEntity) => void;
/** Adds a widget's own controls to the frame; may return a Fill. */
export type Setup<C extends EntityOptions> = (f: Frame, cfg: C, ctx: WidgetContext) => Fill | null | void;
export type Cfg<K extends WidgetType> = WidgetConfigOf<K>;

export function frame(cfg: CardOptions, extraClass?: string): Frame {
  var card = el("div", "card" + (extraClass ? " " + extraClass : ""));
  card.className += sized(card, cfg) + (cfg.header === false ? " no-head" : "");
  var head = el("div", "head");
  var icon = el("span", "icon badge");
  var titles = el("div", "titles");
  var name = el("div", "name");
  var state = el("div", "state");
  var headActions = el("div", "head-actions");
  titles.appendChild(name);
  titles.appendChild(state);
  head.appendChild(icon);
  head.appendChild(titles);
  head.appendChild(headActions);
  var body = el("div", "body");
  var actions = el("div", "actions");
  card.appendChild(head);
  card.appendChild(body);
  card.appendChild(actions);
  return { card, head, icon, name, state, headActions, body, actions, baseClass: card.className };
}

// Make the whole card a tap target (wall tablets). Buttons inside simply bubble up to it.
export function clickable(f: Frame, onClick: () => void) {
  f.baseClass += " clickable";
  f.card.className += " clickable";
  f.card.onclick = onClick;
}

// Set a big value and refit its font only when the text actually changed.
export function setBig(node: HTMLElement, text: string) {
  if (node.textContent === text) return;
  node.textContent = text;
  fitText(node);
}

// label: text, or "mdi:name" for an icon button.
export function addButton(f: Frame, label: string, onClick?: () => void, title?: string): HTMLButtonElement {
  var b = el("button", /^mdi:/.test(label) ? "icon-button" : null);
  if (/^mdi:/.test(label)) setIcon(b, label);
  else b.textContent = label;
  if (title) b.title = title;
  if (onClick) b.onclick = onClick;
  f.actions.appendChild(b);
  return b;
}

/**
 * Widget bound to one entity. setup(f, cfg, ctx) adds its own controls and may
 * return fill(s), which is called on every update.
 */
export function entityWidget<C extends EntityOptions>(cfg: C, ctx: WidgetContext, setup?: Setup<C>): Widget {
  var id = cfg.entity;
  var f = frame(cfg);
  // Domain class drives the "on" colour (lights amber, climate orange…), see style.css.
  f.baseClass += " d-" + domainOf(id);
  var fill = setup ? setup(f, cfg, ctx) : null;

  return {
    el: f.card,
    entities: [id],
    update() {
      var s = ctx.getState(id);
      var icon = entityIcon(id, s, cfg.icon);
      setIcon(f.icon, icon[0], icon[1]);
      if (!s) {
        f.name.textContent = cfg.name || id;
        f.state.textContent = t("w.notFoundId", id);
        f.card.className = f.baseClass + " missing";
        return;
      }
      f.name.textContent = cfg.name || nameOf(s);
      f.name.title = id;
      f.state.textContent = formatState(s);
      var cls = f.baseClass;
      if (isOn(s)) cls += " on";
      if (s.state === "unavailable") cls += " unavailable";
      f.card.className = cls;
      if (fill) fill(s);
    },
    destroy() {
      if (f.destroy) f.destroy();
    },
  };
}

/** Runs a button's service, or presses/toggles its entity. */
export function runAction(cfg: { entity?: string; service?: string; data?: ServiceData }, ctx: WidgetContext) {
  if (cfg.service) {
    // "domain.service", checked at build time.
    var dot = cfg.service.indexOf(".");
    ctx.callService(cfg.service.slice(0, dot), cfg.service.slice(dot + 1), cfg.entity || null, cfg.data);
  } else if (cfg.entity) {
    var d = domainOf(cfg.entity);
    ctx.callService(d, PRESS_SERVICE[d] || "toggle", cfg.entity);
  }
}

