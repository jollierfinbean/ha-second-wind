// The settings panel: logging in, forgetting the token, and the theme picker.
import { test, expect, openDashboard, saveLogin } from "./fixtures.ts";
import { GOOD_TOKEN } from "./mock-ha.ts";

test("without a token, the login form shows and validates", async ({ page, ha }) => {
  await page.goto("");
  await expect(page.locator("#login")).toBeVisible();
  await expect(page.locator("#loginTitle")).toHaveText("Connect");
  await expect(page.locator("#closeBtn")).toBeHidden();
  await expect(page.locator("#urlInput")).toHaveValue("http://127.0.0.1:1"); // built-in server

  await page.locator("#urlInput").fill("");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#loginErr")).toHaveText("Enter the URL and token.");

  await page.locator("#urlInput").fill("ftp://example");
  await page.locator("#tokenInput").fill(GOOD_TOKEN);
  await page.locator("#connectBtn").click();
  await expect(page.locator("#loginErr")).toHaveText("Invalid URL: URL must start with https:// or http://");

  await page.locator("#urlInput").fill(ha.url);
  await page.locator("#tokenInput").press("Enter");
  await expect(page.locator("#dashboard")).toBeVisible();
  await expect(page.locator("#login")).toBeHidden();
  await expect(page.locator("#dot")).toHaveClass(/\bok\b/);

  // Saved on this device: a reload connects without asking.
  await page.reload();
  await expect(page.locator("#dot")).toHaveClass(/\bok\b/);
  await expect(page.locator("#dashboard")).toBeVisible();
});

test("forgetting the token logs out", async ({ page, ha }) => {
  await openDashboard(page, ha);
  await page.locator("#settingsBtn").click();
  await expect(page.locator("#loginTitle")).toHaveText("Settings");
  await expect(page.locator("#tokenInput")).toHaveValue(GOOD_TOKEN);
  await page.locator("#forgetBtn").click();

  await expect(page.locator("#login")).toBeVisible();
  await expect(page.locator("#tokenInput")).toHaveValue("");
  await expect(page.locator("#closeBtn")).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("ha_token"))).toBeNull();
});

test("a rejected token opens the settings with the reason", async ({ page, ha }) => {
  await saveLogin(page, ha, "wrong-token");
  await page.goto("");
  await expect(page.locator("#login")).toBeVisible();
  await expect(page.locator("#loginErr")).toHaveText("Login failed: Invalid access token or password");
  await expect(page.locator("#dot")).toHaveClass(/\berr\b/);
  expect(await page.evaluate(() => localStorage.getItem("ha_token"))).toBeNull();
});

test("the theme picker switches and remembers the theme", async ({ page, ha }) => {
  await openDashboard(page, ha);
  const html = page.locator("html");
  await expect(html).toHaveClass("theme-dark");

  await page.locator("#settingsBtn").click();
  const select = page.locator("#themeSelect");
  await expect(select.locator("option")).toHaveText([
    "Dashboard default (Dark)", "Follow device (light/dark)", "Follow the sun", "Dark", "Light", "Black", "ocean",
  ]);
  await select.selectOption("light");
  await expect(html).toHaveClass("theme-light");

  await select.selectOption("ocean");
  await expect(html).toHaveClass("theme-dark theme-ocean");
  expect(await html.evaluate((el) => el.style.getPropertyValue("--accent"))).toBe("#00aaff");

  await page.locator("#closeBtn").click();
  await expect(page.locator("#dashboard")).toBeVisible();
  await page.reload();
  await expect(html).toHaveClass("theme-dark theme-ocean");
});

test("the sun theme follows sun.sun", async ({ page, ha }) => {
  await openDashboard(page, ha);
  await page.locator("#settingsBtn").click();
  await page.locator("#themeSelect").selectOption("sun");
  await expect(page.locator("html")).toHaveClass("theme-light"); // above_horizon
  ha.setState("sun.sun", "below_horizon");
  await expect(page.locator("html")).toHaveClass("theme-dark");
});
