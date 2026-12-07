// Compiles the dashboard definition into the bundle at build time, as the virtual module
// "virtual:dashboard".
//
//   import dashboard from "virtual:dashboard";
//   dashboard.config  – normalized, validated config (see build/normalize.ts)
//   dashboard.server  – HA_URL from .env*, else `server` from the dashboard file, else null
//   dashboard.token   – HA_TOKEN from .env*, else null
//   dashboard.icons   – SVG paths of the MDI icons known at build time (used + defaults)
//
// Every MDI icon is also written to <outDir>/mdi/<shard>.json (see src/icon-shards.ts; served
// from memory in dev), so icons customized in Home Assistant can be loaded on demand without
// bundling all ~7400 icons.
//
// The definition is dashboard.html (see compile.ts and dashboard-html.ts). HA_DASHBOARD (env or .env*) picks
// another file, e.g. one per device:
//   HA_DASHBOARD=tablet.html npm run build -- --outDir dist-tablet
//
// HA_DEMO=1 builds the demo: src/socket.ts is swapped for src/demo/socket.ts, a Home Assistant
// simulated in the page, and the page connects to it without a URL or token. HA_URL and HA_TOKEN
// are ignored. scripts/build-site.ts builds the example dashboards this way for GitHub Pages.
//
// Errors fail the build (and show the error overlay in dev). That includes a dashboard file that
// does not exist when HA_DASHBOARD names it or when building (build/dashboard-file.ts).
import fs from "node:fs";
import path from "node:path";
import { loadEnv, type Logger, type Plugin } from "vite";
import { defaultConfig } from "./normalize.ts";
import { compileDashboard, type CompiledDashboard } from "./compile.ts";
import { missingDashboardError } from "./dashboard-file.ts";
import * as mdiExports from "@mdi/js";
import { ALL_DEFAULT_ICONS } from "../src/icon-defaults.ts";
import { SHARD_COUNT, iconKey, shardOf } from "../src/icon-shards.ts";
import type { DashboardBundle, DashboardConfig } from "../src/types.ts";

type IconPaths = Record<string, string>;
const mdi: Partial<IconPaths> = mdiExports;

const iconPath = (name: string) => (/^[a-z0-9-]+$/.test(name) ? mdi[iconKey(name)] : undefined);
const iconExists = (name: string) => typeof iconPath(name) === "string";
// Shards are keyed by @mdi/js export name, not icon name: key → name is ambiguous (mdiAlphaABox is
// "alpha-a-box", mdiMoleculeCo2 is "molecule-co2"), name → key is not.
let shardsCache: IconPaths[] | null = null;
function shards(): IconPaths[] {
  if (shardsCache) return shardsCache;
  const list: IconPaths[] = [];
  for (let i = 0; i < SHARD_COUNT; i++) list.push({});
  for (const [key, svgPath] of Object.entries(mdi)) {
    const shard = list[shardOf(key)];
    if (shard && /^mdi[A-Z0-9]/.test(key) && typeof svgPath === "string") shard[key] = svgPath;
  }
  return (shardsCache = list);
}

const missingDefaults = ALL_DEFAULT_ICONS.filter((n) => !iconExists(n));
if (missingDefaults.length) throw new Error("src/icon-defaults.ts uses unknown MDI icons: " + missingDefaults.join(", "));

const VIRTUAL_ID = "virtual:dashboard";
const RESOLVED_ID = "\0" + VIRTUAL_ID;
const DEFAULT_FILE = "dashboard.html";
const SOCKET_FILE = path.resolve(import.meta.dirname, "../src/socket.ts");
const DEMO_SOCKET_FILE = path.resolve(import.meta.dirname, "../src/demo/socket.ts");
/** What the demo page shows as its server; the demo socket ignores it. */
const DEMO_SERVER = "https://demo.invalid";

export default function dashboardPlugin(): Plugin {
  // Set in configResolved, which runs before every other hook.
  let root = "";
  let env: Record<string, string> = {};
  let logger: Logger;
  let isBuild = false;
  let outDir = "";
  let demo = false;

  function resolveFile() {
    return path.resolve(root, env.HA_DASHBOARD || DEFAULT_FILE);
  }

  function compile(file: string): CompiledDashboard {
    return compileDashboard(fs.readFileSync(file, "utf8"), path.basename(file), { iconExists });
  }

  return {
    name: "ha-dashboard",

    configResolved(config) {
      root = config.root;
      // Only HA_* variables are read; nothing else from .env is exposed to the bundle.
      env = loadEnv(config.mode, config.envDir || config.root, "HA_");
      logger = config.logger;
      isBuild = config.command === "build";
      outDir = path.resolve(config.root, config.build.outDir);
      demo = !!env.HA_DEMO && env.HA_DEMO !== "0";
    },

    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },

    load(id) {
      // The demo swaps the real WebSocket for the simulated Home Assistant.
      if (demo && id === SOCKET_FILE) return "export { openSocket } from " + JSON.stringify(DEMO_SOCKET_FILE) + ";";
      if (id !== RESOLVED_ID) return;
      const file = resolveFile();
      let config: DashboardConfig;
      let used: string[] = [];
      if (fs.existsSync(file)) {
        this.addWatchFile(file);
        ({ config, icons: used } = compile(file));
      } else {
        const problem = missingDashboardError(path.basename(file), !!env.HA_DASHBOARD, isBuild);
        if (problem) this.error("[ha-dashboard] " + problem);
        logger.warn("[ha-dashboard] " + path.basename(file) + " not found, using the default 'All' view");
        config = defaultConfig();
      }

      const token = demo ? "demo" : env.HA_TOKEN || null;
      if (token && isBuild && !demo) {
        logger.warn("[ha-dashboard] HA_TOKEN is embedded in the build. Anyone who can load the page can read it.");
      }
      const icons: IconPaths = {};
      for (const name of ALL_DEFAULT_ICONS.concat(used)) {
        const svgPath = iconPath(name);
        if (svgPath) icons[name] = svgPath;
      }
      const bundle: DashboardBundle = { config, server: demo ? DEMO_SERVER : env.HA_URL || config.server || null, token, icons };
      return "export default " + JSON.stringify(bundle) + ";";
    },

    // Icon shards for on-demand loading. Written directly (not emitted as assets) to keep the
    // build log short.
    closeBundle() {
      if (!isBuild) return;
      const dir = path.join(outDir, "mdi");
      fs.mkdirSync(dir, { recursive: true });
      shards().forEach((shard, i) => fs.writeFileSync(path.join(dir, i + ".json"), JSON.stringify(shard)));
    },

    configureServer(server) {
      // Serve mdi/<shard>.json from memory in dev.
      server.middlewares.use((req, res, next) => {
        const m = /^\/mdi\/(\d+)\.json$/.exec((req.url || "").split("?")[0] || "");
        if (!m) return next();
        const shard = shards()[Number(m[1])];
        res.statusCode = shard ? 200 : 404;
        res.setHeader("Content-Type", "application/json");
        res.end(shard ? JSON.stringify(shard) : "{}");
      });

      // Reload the page when the dashboard file changes, appears or disappears.
      const file = resolveFile();
      server.watcher.add(file);
      const reload = (changed: string) => {
        if (path.resolve(changed) !== file) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("change", reload);
      server.watcher.on("add", reload);
      server.watcher.on("unlink", reload);
    },
  };
}
