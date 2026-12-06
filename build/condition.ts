// Compiles if="…" conditions (src/types.ts Condition) at build time, so mistakes fail the build
// with a line number. src/condition.ts evaluates the result in the browser.
//
//   if="binary_sensor.washer"                      the entity is "on"
//   if="lock.front_door == unlocked"               == and != compare the state as text
//   if="media_player.tv in playing, paused"        any of several values (also: not in)
//   if="sensor.outdoor_temperature < -15"          <, >, <=, >= compare numbers
//   if="climate.sauna.current_temperature >= 60"   an attribute instead of the state
//   if='weather.home == "partly cloudy"'           quotes for values with spaces or commas
//   if="lock.front_door == unlocked and sun.sun == below_horizon or binary_sensor.alarm"
//
// "and" binds tighter than "or"; there are no parentheses.
import type { Comparison, Condition } from "../src/types.ts";

type Token = { kind: "word" | "text" | "op" | "comma"; value: string };

const OPS = ["==", "!=", "<=", ">=", "<", ">"];
const TARGET = /^([a-z0-9_]+\.[a-z0-9_]+)(?:\.([a-z0-9_]+))?$/;
const NUMBER = /^-?\d+(\.\d+)?$/;

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source.charAt(i);
    if (/\s/.test(c)) {
      i++;
    } else if (c === '"' || c === "'") {
      const end = source.indexOf(c, i + 1);
      if (end === -1) throw new Error("missing closing " + c);
      tokens.push({ kind: "text", value: source.slice(i + 1, end) });
      i = end + 1;
    } else if (c === ",") {
      tokens.push({ kind: "comma", value: c });
      i++;
    } else if (/[=!<>]/.test(c)) {
      const op = OPS.find((o) => source.startsWith(o, i));
      if (!op) throw new Error('unknown operator "' + source.slice(i, i + 2).trim() + '". Use ==, !=, <, >, <= or >=');
      tokens.push({ kind: "op", value: op });
      i += op.length;
    } else {
      let end = i;
      while (end < source.length && !/[\s"',=!<>]/.test(source.charAt(end))) end++;
      tokens.push({ kind: "word", value: source.slice(i, end) });
      i = end;
    }
  }
  return tokens;
}

const isWord = (t: Token | undefined, value: string) => !!t && t.kind === "word" && t.value === value;
const show = (t: Token | undefined) => (t ? '"' + t.value + '"' : "the end");

/** Parses an if="…" value; throws an Error with a message for the dashboard author. */
export function parseCondition(source: string): Condition {
  const tokens = tokenize(source);
  if (!tokens.length) throw new Error("is empty");
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function value(after: string): string {
    const t = next();
    if (!t || t.kind === "op" || t.kind === "comma" || (t.kind === "word" && /^(and|or)$/.test(t.value))) {
      throw new Error("expected a value after " + after + ", got " + show(t));
    }
    return t.value;
  }

  function list(after: string): string[] {
    const values = [value(after)];
    while (peek() && peek()?.kind === "comma") {
      next();
      values.push(value(","));
    }
    return values;
  }

  function test(): Comparison {
    const t = next();
    const m = t && t.kind === "word" ? TARGET.exec(t.value) : null;
    if (!m || !m[1]) {
      throw new Error("expected an entity like binary_sensor.door or an attribute like climate.sauna.current_temperature, got " + show(t));
    }
    const target = { entity: m[1], attribute: m[2] || null };
    const op = peek();
    if (!op || isWord(op, "and") || isWord(op, "or")) return { ...target, op: "==", values: ["on"] };
    next();
    if (isWord(op, "in")) return { ...target, op: "==", values: list("in") };
    if (isWord(op, "not")) {
      if (!isWord(next(), "in")) throw new Error('expected "in" after "not"');
      return { ...target, op: "!=", values: list("not in") };
    }
    if (op.kind !== "op") throw new Error("expected ==, !=, <, >, <=, >=, in or not in after " + m[0] + ", got " + show(op));
    if (op.value === "==" || op.value === "!=") return { ...target, op: op.value, values: [value(op.value)] };
    const n = next();
    if (!n || n.kind !== "word" || !NUMBER.test(n.value)) throw new Error(op.value + " needs a number, got " + show(n));
    return { ...target, op: op.value as "<" | ">" | "<=" | ">=", value: Number(n.value) };
  }

  const groups: Condition = [];
  let group: Comparison[] = [test()];
  while (pos < tokens.length) {
    const t = next();
    if (isWord(t, "and")) group.push(test());
    else if (isWord(t, "or")) {
      groups.push(group);
      group = [test()];
    } else {
      throw new Error("unexpected " + show(t) + ". Join tests with and / or" + (t && t.kind === "comma" ? ', and use "in" for a list of values' : ""));
    }
  }
  groups.push(group);
  return groups;
}
