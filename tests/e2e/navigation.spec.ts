// Tabs, links to subviews and their back button, and the auto view.
import { test, expect, openDashboard, card } from "./fixtures.ts";

test("tabs list every view but subviews", async ({ page, ha }) => {
  await openDashboard(page, ha);
  await expect(page.locator("#tabs a.tab")).toHaveText(["Home", "Other", "Lights"]);
  await expect(page.locator("#tabs a.tab.active")).toHaveText("Home");
  await expect(page).toHaveTitle("Home – Test home");

  await page.locator("#tabs a.tab", { hasText: "Other" }).click();
  await expect(page).toHaveURL(/#other$/);
  await expect(page.locator("#tabs a.tab.active")).toHaveText("Other");
});

test("a link opens its subview, and back returns", async ({ page, ha }) => {
  await openDashboard(page, ha, "home");
  await card(page, "sensor.room_temperature").click();
  await expect(page).toHaveURL(/#room$/);
  await expect(page.locator(".subview-title")).toHaveText("Room");
  await expect(card(page, "cover.blinds")).toBeVisible();

  const back = page.locator("#tabs .tab.back");
  await expect(back).toHaveText("Home");
  await back.click();
  await expect(page).toHaveURL(/#home$/);
  await expect(page.locator("#tabs a.tab.active")).toHaveText("Home");
});

test("back returns to the view the link was on", async ({ page, ha }) => {
  await openDashboard(page, ha, "other");
  await page.locator(".link-card", { hasText: "To the room" }).click();
  await expect(page.locator("#tabs .tab.back")).toHaveText("Other");
});

test("a subview opened directly goes back to the first view that links to it", async ({ page, ha }) => {
  await openDashboard(page, ha, "room");
  await expect(page.locator("#tabs .tab.back")).toHaveText("Home");
});

test("the auto view lists entities of the chosen domains", async ({ page, ha }) => {
  await openDashboard(page, ha, "lights");
  await expect(page.locator("#content h3")).toHaveText(["light (2)"]);
  await expect(card(page, "light.kitchen")).toBeVisible();
  await expect(card(page, "light.porch")).toBeVisible();
  await expect(card(page, "switch.coffee")).toHaveCount(0);
});

test("an unknown hash shows the first view", async ({ page, ha }) => {
  await openDashboard(page, ha, "no-such-view");
  await expect(page.locator("#tabs a.tab.active")).toHaveText("Home");
});
