// @vitest-environment happy-dom
// Views from the URL hash, and where a subview's back button goes.
import { describe, expect, it } from "vitest";
import { backTarget, tabViews, viewForHash } from "../../src/navigation.ts";
import type { ViewConfig, Views } from "../../src/types.ts";

function view(path: string, extra: Partial<ViewConfig> = {}): ViewConfig {
  return {
    title: path, icon: "", path, type: "widgets", columns: null, domains: null,
    subview: false, back: null, backlinks: [], widgets: [], ...extra,
  };
}

const home = view("home");
const other = view("other");
const room = view("room", { subview: true, backlinks: ["home", "other"] });
const fixed = view("fixed", { subview: true, back: "other", backlinks: ["home"] });
const views: Views = [home, other, room, fixed];

describe("viewForHash", () => {
  it("finds the view by path", () => {
    expect(viewForHash(views, "#other")).toBe(other);
    expect(viewForHash([home, view("living room")], "#living%20room").path).toBe("living room");
  });

  it("falls back to the first view", () => {
    expect(viewForHash(views, "")).toBe(home);
    expect(viewForHash(views, "#nope")).toBe(home);
    expect(viewForHash(views, "#%E0%A4%A")).toBe(home); // malformed escape
  });
});

describe("backTarget", () => {
  it("uses back= when set", () => {
    expect(backTarget(views, fixed, "home")).toBe(other);
  });

  it("goes back where the user came from, if that view links here", () => {
    expect(backTarget(views, room, "other")).toBe(other);
  });

  it("otherwise uses the first view that links here", () => {
    expect(backTarget(views, room, null)).toBe(home);
    expect(backTarget(views, room, "fixed")).toBe(home);
  });

  it("falls back to the first tab", () => {
    expect(backTarget(views, view("lost", { subview: true }), null)).toBe(home);
  });
});

describe("tabViews", () => {
  it("leaves out subviews", () => {
    expect(tabViews(views)).toEqual([home, other]);
  });
});
