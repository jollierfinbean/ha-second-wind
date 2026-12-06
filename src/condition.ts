// Evaluates if="…" conditions, compiled at build time by build/condition.ts. Pure: no DOM.
import type { Comparison, Condition, HassEntity } from "./types.ts";

/** The entities a condition reads, so the widget is told when they change. */
export function conditionEntities(cond: Condition): string[] {
  var ids: string[] = [];
  cond.forEach(function (group) {
    group.forEach(function (c) {
      if (ids.indexOf(c.entity) === -1) ids.push(c.entity);
    });
  });
  return ids;
}

function holds(c: Comparison, getState: (entityId: string) => HassEntity | undefined): boolean {
  var s = getState(c.entity);
  if (!s) return false;
  var raw: unknown = c.attribute ? s.attributes[c.attribute] : s.state;
  if (raw == null) return false;
  if (c.op === "==" || c.op === "!=") {
    var text = typeof raw === "string" ? raw : typeof raw === "number" || typeof raw === "boolean" ? String(raw) : JSON.stringify(raw);
    return (c.values.indexOf(text) !== -1) === (c.op === "==");
  }
  var n = typeof raw === "number" ? raw : typeof raw === "string" ? parseFloat(raw) : NaN;
  if (isNaN(n)) return false;
  switch (c.op) {
    case "<": return n < c.value;
    case ">": return n > c.value;
    case "<=": return n <= c.value;
    case ">=": return n >= c.value;
  }
}

/** True when every test of at least one group holds. */
export function evaluateCondition(cond: Condition, getState: (entityId: string) => HassEntity | undefined): boolean {
  for (var i = 0; i < cond.length; i++) {
    var group = cond[i] || [];
    var all = true;
    for (var j = 0; j < group.length && all; j++) {
      var c = group[j];
      if (c && !holds(c, getState)) all = false;
    }
    if (all) return true;
  }
  return false;
}
