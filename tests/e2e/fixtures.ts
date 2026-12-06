// Test fixtures: a fresh fake Home Assistant per test, the legacy bundle on request, and a check
// that the page logged no unexpected errors.
import { test as base, expect, type Page } from "@playwright/test";
import { GOOD_TOKEN, startMockHa, type MockHa } from "./mock-ha.ts";
import { STATES } from "./states.ts";

export interface TestOptions {
  /** Load the old-browser bundle instead of the modern one. */
  legacy: boolean;
}

interface Fixtures {
  ha: MockHa;
  /** Console errors the current test expects (e.g. a failing WebSocket). */
  allowErrors: (pattern: RegExp) => void;
}

/**
 * index.html as a browser without ES modules sees it: the module scripts gone and the nomodule
 * ones (SystemJS loader, polyfills, legacy entry) enabled.
 */
function legacyHtml(html: string): string {
  return html
    .replace(/<script type="module"[\s\S]*?<\/script>/g, "")
    .replace(/<link rel="modulepreload"[^>]*>/g, "")
    .replace(/ nomodule/g, "");
}

export const test = base.extend<TestOptions & Fixtures & { errors: { list: string[]; allowed: RegExp[] } }>({
  legacy: [false, { option: true }],

  ha: async ({}, use) => {
    const ha = await startMockHa(STATES);
    await use(ha);
    await ha.close();
  },

  errors: async ({}, use) => {
    await use({ list: [], allowed: [] });
  },

  allowErrors: async ({ errors }, use) => {
    await use((pattern) => {
      errors.allowed.push(pattern);
    });
  },

  page: async ({ page, legacy, errors }, use) => {
    await page.route("**/favicon.ico", (route) => route.fulfill({ status: 204 }));
    if (legacy) {
      await page.route(
        (url) => url.pathname === "/" || url.pathname.endsWith("/index.html"),
        async (route) => {
          const response = await route.fetch();
          await route.fulfill({ response, body: legacyHtml(await response.text()) });
        },
      );
    }
    page.on("pageerror", (e) => errors.list.push("exception: " + e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.list.push("console: " + m.text());
    });
    await use(page);
    const unexpected = errors.list.filter((e) => !errors.allowed.some((p) => p.test(e)));
    expect(unexpected, "errors in the page").toEqual([]);
  },
});

export { expect };

/** Saves the fake Home Assistant's URL and a token on the "device", as the settings form would. */
export async function saveLogin(page: Page, ha: MockHa, token = GOOD_TOKEN) {
  // Only on the first load, so a test can change or clear them and reload.
  await page.addInitScript(
    ({ url, token }) => {
      if (sessionStorage.getItem("e2e-login")) return;
      sessionStorage.setItem("e2e-login", "1");
      localStorage.setItem("ha_url", url);
      localStorage.setItem("ha_token", token);
    },
    { url: ha.url, token },
  );
}

/** Logs in and opens a view; resolves once its widgets are on the page. */
export async function openDashboard(page: Page, ha: MockHa, path = "") {
  await saveLogin(page, ha);
  await page.goto(path ? "#" + path : "");
  await expect(page.locator("#dot")).toHaveClass(/\bok\b/);
  await expect(page.locator("#content > *").first()).toBeVisible();
}

/** The card of an entity widget. */
export function card(page: Page, entityId: string) {
  return page.locator(".card").filter({ has: page.locator('.name[title="' + entityId + '"]') });
}
