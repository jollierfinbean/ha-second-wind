// Connection problems: an unreachable server, Home Assistant restarting, and the bundle in use.
import { test, expect, openDashboard, card } from "./fixtures.ts";

test("an unreachable server shows the banner and the settings", async ({ page, allowErrors }) => {
  allowErrors(/WebSocket connection to 'ws:\/\/127\.0\.0\.1:1\/api\/websocket' failed/);
  await page.addInitScript(() => {
    localStorage.setItem("ha_url", "http://127.0.0.1:1");
    localStorage.setItem("ha_token", "anything");
  });
  await page.goto("");
  await expect(page.locator("#banner")).toContainText("Can't reach 127.0.0.1:1 – retrying…");
  await expect(page.locator("#dot")).toHaveClass(/\berr\b/);
  await expect(page.locator("#login")).toBeVisible();
  await expect(page.locator("#loginErr")).toContainText("Can't reach 127.0.0.1:1");
});

test("reconnects after Home Assistant restarts, and catches up on missed changes", async ({ page, ha }) => {
  await openDashboard(page, ha, "home");
  expect(ha.connections()).toBe(1);

  ha.dropConnections();
  await expect(page.locator("#dot")).not.toHaveClass(/\bok\b/);
  // Changed while the page was disconnected: comes with the fresh states after reconnecting.
  ha.setState("lock.front", "unlocked");

  await expect(page.locator("#dot")).toHaveClass(/\bok\b/, { timeout: 15000 });
  expect(ha.connections()).toBe(2);
  await expect(card(page, "lock.front").locator(".state")).toHaveText("Unlocked");

  // The forecast subscription was renewed, and taps still work.
  await expect(card(page, "weather.home").locator(".fc").first()).toBeVisible();
  await card(page, "light.kitchen").click();
  await expect(card(page, "light.kitchen")).toHaveClass(/\bon\b/);
});

test("runs the expected bundle", async ({ page, ha, legacy }) => {
  await openDashboard(page, ha);
  const systemJs = await page.evaluate(() => "System" in window);
  // The legacy bundle is loaded by SystemJS; the modern one is native ES modules.
  expect(systemJs).toBe(legacy);
});
