// Translations: the type system makes sure every language has every key; this checks the
// contents.
import { describe, expect, it } from "vitest";
import { STRINGS, hasKey, type MessageKey } from "../../src/i18n.ts";

const placeholders = (s: string) => (s.match(/\{\d+\}/g) || []).sort();
const tags = (s: string) => (s.match(/<\/?[a-z]+>/g) || []).sort();

describe.each(Object.keys(STRINGS).filter((l) => l !== "en") as (keyof typeof STRINGS)[])("%s", (lang) => {
  const keys = Object.keys(STRINGS.en) as MessageKey[];

  it.each(keys)("%s has the same {n} placeholders and HTML tags as English", (key) => {
    const text = STRINGS[lang][key];
    expect(text.trim()).not.toBe("");
    expect(placeholders(text)).toEqual(placeholders(STRINGS.en[key]));
    expect(tags(text)).toEqual(tags(STRINGS.en[key]));
  });

  it("has the same number of weekdays and months", () => {
    for (const key of ["date.weekdays", "date.weekdaysShort", "date.months"] as const) {
      expect(STRINGS[lang][key].split(",").length).toBe(STRINGS.en[key].split(",").length);
    }
  });
});

it("hasKey only accepts English keys", () => {
  expect(hasKey("state.on")).toBe(true);
  expect(hasKey("state.nope")).toBe(false);
  expect(hasKey("toString")).toBe(false);
});
