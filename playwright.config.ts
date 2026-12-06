// Browser tests (tests/e2e): the built dashboard against a fake Home Assistant, in Chromium.
// The "legacy" project runs the same tests on the old-browser (ES5 + SystemJS) bundle.
import { defineConfig, devices } from "@playwright/test";
import type { TestOptions } from "./tests/e2e/fixtures.ts";

const PORT = 4180;
const CI = !!process.env.CI;

export default defineConfig<TestOptions>({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:" + PORT + "/",
    viewport: { width: 1024, height: 768 },
    trace: "retain-on-failure",
    // The page talks to the fake Home Assistant on localhost. Chromium's Local Network Access
    // checks would block that for the legacy project, whose index.html is rewritten by the test.
    permissions: ["local-network-access"],
  },
  projects: [
    { name: "modern", use: { legacy: false } },
    { name: "legacy", use: { legacy: true } },
  ],
  webServer: {
    // Build the test dashboard into its own directory and serve it.
    command:
      "npx vite build --outDir dist-e2e --emptyOutDir --logLevel warn && " +
      "npx vite preview --outDir dist-e2e --host 127.0.0.1 --port " + PORT + " --strictPort",
    url: "http://127.0.0.1:" + PORT + "/",
    reuseExistingServer: false,
    timeout: 120000,
    // Set explicitly so .env.local (your real server and token) never reaches the test build.
    // Port 1 is never reachable; each test points the page at its own fake Home Assistant.
    env: { HA_DASHBOARD: "tests/e2e/dashboard.html", HA_URL: "http://127.0.0.1:1", HA_TOKEN: "" },
  },
});
