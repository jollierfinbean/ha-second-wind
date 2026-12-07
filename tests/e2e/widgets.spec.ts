// Widgets show Home Assistant's states, and taps call the right services.
import { test, expect, openDashboard, card } from "./fixtures.ts";

test.beforeEach(async ({ page, ha }) => {
  await openDashboard(page, ha, "home");
});

test("shows states", async ({ page }) => {
  await expect(card(page, "light.kitchen").locator(".name")).toHaveText("Kitchen light");
  await expect(card(page, "light.kitchen").locator(".state")).toHaveText("Off");
  await expect(card(page, "sensor.outside")).toContainText("-3.5 °C"); // digits="1"
  await expect(card(page, "lock.front").locator(".state")).toHaveText("Locked");
  const ghost = page.locator(".card.missing");
  await expect(ghost.locator(".name")).toHaveText("Ghost");
  await expect(ghost.locator(".state")).toHaveText("Not found: light.ghost");

  const list = page.locator(".card.list");
  await expect(list.locator(".list-row")).toHaveCount(2);
  await expect(list.locator(".list-row").nth(0)).toContainText("Back door");
  await expect(list.locator(".list-row").nth(0)).toContainText("Closed");
  await expect(list.locator(".list-row").nth(1)).toHaveClass(/\bon\b/);

  await expect(page.locator(".html-card")).toContainText("Outside is -3.46 °C");
});

test("shows the weather forecast from the subscription", async ({ page }) => {
  const weather = card(page, "weather.home");
  await expect(weather).toContainText("3.4");
  await expect(weather.locator(".fc").first()).toBeVisible();
  await expect(weather.locator(".fc-temp").first()).toHaveText("2°");
});

test("tapping a light toggles it", async ({ page, ha }) => {
  const light = card(page, "light.kitchen");
  await light.click();
  await expect(light).toHaveClass(/\bon\b/);
  await expect(light.locator(".state")).toContainText("On");
  expect(ha.calls).toEqual([{ domain: "light", service: "toggle", entityId: "light.kitchen", data: {} }]);
});

test("a toggle card toggles its switch", async ({ page, ha }) => {
  await card(page, "switch.coffee").click();
  await expect(card(page, "switch.coffee").locator(".switch")).toHaveClass(/\bon\b/);
  expect(ha.calls[0]).toMatchObject({ domain: "switch", service: "toggle", entityId: "switch.coffee" });
});

test("buttons and actions call their services", async ({ page, ha }) => {
  // The scene's state is just when it was last used, so the card does not show it.
  await expect(card(page, "scene.evening").locator(".state")).toBeHidden();
  await card(page, "scene.evening").click();
  await page.locator(".card", { hasText: "All off" }).click();
  await expect.poll(() => ha.calls.length).toBe(2);
  expect(ha.calls).toEqual([
    { domain: "scene", service: "turn_on", entityId: "scene.evening", data: {} },
    { domain: "light", service: "turn_off", entityId: null, data: { entity_id: "all" } },
  ]);
});

test("tapping a row in an entities card toggles it", async ({ page, ha }) => {
  const porch = page.locator(".card.list .list-row").nth(1);
  await porch.click();
  await expect(porch).not.toHaveClass(/\bon\b/);
  expect(ha.calls[0]).toMatchObject({ service: "toggle", entityId: "light.porch" });
});

test("state changes from Home Assistant update the cards", async ({ page, ha }) => {
  ha.setState("sensor.outside", "1.04");
  await expect(card(page, "sensor.outside")).toContainText("1 °C");
  await expect(page.locator(".html-card")).toContainText("Outside is 1.04 °C");
  ha.setState("lock.front", "unlocked");
  await expect(card(page, "lock.front").locator(".state")).toHaveText("Unlocked");
});
