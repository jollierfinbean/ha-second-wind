// if="…": widgets appear and disappear as the states in their conditions change.
import { test, expect, openDashboard } from "./fixtures.ts";

test.beforeEach(async ({ page, ha }) => {
  await openDashboard(page, ha, "other");
});

test("a heading shows while its entity is on", async ({ page, ha }) => {
  const heading = page.locator(".widget-heading", { hasText: "Back door is open" });
  await expect(page.getByText("To the room")).toBeVisible();
  await expect(heading).toBeHidden();
  ha.setState("binary_sensor.back_door", "on");
  await expect(heading).toBeVisible();
  ha.setState("binary_sensor.back_door", "off");
  await expect(heading).toBeHidden();
});

test("an and-condition on a state and an attribute", async ({ page, ha }) => {
  const blinds = page.locator(".card", { hasText: "Blinds here" });
  await expect(blinds).toBeVisible(); // outside -3.46, position 70
  ha.setState("cover.blinds", "open", { friendly_name: "Blinds", current_position: 20 });
  await expect(blinds).toBeHidden();
  ha.setState("cover.blinds", "open", { friendly_name: "Blinds", current_position: 90 });
  await expect(blinds).toBeVisible();
  await expect(blinds).toContainText("90 %"); // kept updating while hidden
  ha.setState("sensor.outside", "1.5");
  await expect(blinds).toBeHidden();
});

test("a row with a list condition, and its widgets still work", async ({ page, ha }) => {
  const coffee = page.locator(".card", { hasText: "Coffee here" });
  await expect(coffee).toBeHidden();
  ha.setState("lock.front", "unlocked");
  await expect(coffee).toBeVisible();
  await coffee.click();
  await expect.poll(() => ha.calls).toEqual([{ domain: "switch", service: "toggle", entityId: "switch.coffee", data: {} }]);
  ha.setState("lock.front", "locked");
  await expect(coffee).toBeHidden();
});
