// Unit tests (tests/unit). Separate from vite.config.ts: the tests need neither the legacy build
// nor the real dashboard, and must not compile home.html from .env.local.
import { defineConfig, type Plugin } from "vitest/config";
import { defaultConfig } from "./build/normalize.ts";
import type { DashboardBundle } from "./src/types.ts";

/** virtual:dashboard for code that imports it (icons.ts): the default config, no icons. */
function stubDashboard(): Plugin {
  const id = "virtual:dashboard";
  const bundle: DashboardBundle = { config: defaultConfig(), server: null, token: null, icons: {} };
  return {
    name: "stub-dashboard",
    resolveId: (source) => (source === id ? "\0" + id : null),
    load: (source) => (source === "\0" + id ? "export default " + JSON.stringify(bundle) + ";" : null),
  };
}

export default defineConfig({
  plugins: [stubDashboard()],
  test: {
    include: ["tests/unit/**/*.test.ts"],
    // Files that need a DOM say so with a `// @vitest-environment happy-dom` comment.
    environment: "node",
  },
});
