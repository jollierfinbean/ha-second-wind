# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Second Wind (`ha-second-wind`) is a Home Assistant dashboard for old wall tablets (iOS 9+, Android 4.4+).
You write the dashboard as tags in `dashboard.html`, and Vite compiles it into a static site with ES5 JavaScript. The code is TypeScript (strict).
English is the primary language for UI, code, comments and docs; Finnish is an optional translation (`language="fi"`).

## Commands

```sh
just setup          # npm install + create .env.local from .env.example
just dev            # vite dev server (--host, port 5173)
just demo [file]    # dev server against the simulated Home Assistant (HA_DEMO=1)
just build          # dashboard.html → dist/   (just build tablet.html dist-tablet)
just lint           # eslint (eslint-plugin-compat + banned DOM methods) + stylelint (unsupported CSS)
just typecheck      # tsc -b: app, build-time and test projects
just test           # vitest (tests/unit); `just test -u` updates snapshots
just e2e            # playwright (tests/e2e): built test dashboard vs. a fake HA, modern + legacy bundle
just check          # typecheck + unit tests + build + check-es5 + check-size (what CI runs, after lint)
just preview        # build, then serve dist/ on port 4173 (--host, for testing on real devices)
just site           # examples as demos → dist-site/ (the GitHub Pages site), then serve it
```

To check a change, run `just lint`, `just check` and `just e2e` (CI runs all three; a pre-commit hook runs lint, typecheck and unit tests). Type errors and errors in `dashboard.html` (unknown tags or attributes, bad entity IDs, missing link targets) fail the build; dashboard errors come with a line number.

**Tests:**
- `tests/unit` (Vitest, `vitest.config.ts`): `build/compile.ts` (snapshot of `dashboard.html`'s config; one case per error message, with its line number), `src/format.ts`, `src/navigation.ts`, `src/i18n.ts`, the demo's simulated home (`demo.test.ts`). DOM-using files start with `// @vitest-environment happy-dom`. `virtual:dashboard` is stubbed with the default config, so tests never read `.env.local`.
- `tests/e2e` (Playwright, `playwright.config.ts`): builds `tests/e2e/dashboard.html` into `dist-e2e/` with `HA_URL`/`HA_TOKEN` pinned (never the real server) and serves it. Each test gets its own fake HA (`mock-ha.ts`, states in `states.ts`) and points the page at it through localStorage (`openDashboard()` in `fixtures.ts`). The `legacy` project rewrites index.html so the nomodule (ES5/SystemJS) bundle runs. Any console error fails a test unless it calls `allowErrors()`.
- New widget or behaviour: add the widget to `tests/e2e/dashboard.html` (and its state to `states.ts`) and a test; new build error: a case in `tests/unit/compile.test.ts`.
- `scripts/check-size.ts` holds the bundle size budgets.

**Demo site (GitHub Pages):**
- `scripts/build-site.ts` builds `dashboard.html` and `examples/*.html` (listed in `EXAMPLES` there) with `HA_DEMO=1` into `dist-site/`; `.github/workflows/pages.yml` publishes it from `main`.
- `HA_DEMO=1` makes the plugin's `load` hook replace `src/socket.ts` with `src/demo/socket.ts`, which speaks the WebSocket protocol to `src/ha.ts` from a simulated home (`src/demo/home.ts`: states, service effects, a 5 s tick). The demo server is `https://demo.invalid`, the token `demo`; `HA_URL`/`HA_TOKEN` are ignored.
- An example that uses a new entity needs it in `reset()` in `src/demo/home.ts`; `tests/unit/demo.test.ts` checks that.

Settings come from `.env.local`, which git ignores:
- `HA_TOKEN` is embedded in the bundle.
- `HA_URL` overrides `server=` from the dashboard file.
- Per tablet: `.env.<name>.local` (git-ignored) holds that tablet's `HA_DASHBOARD`, `HA_TOKEN` and `HA_URL`; `just dev <name>` and `just build-for <name>` pass `--mode <name>` so Vite reads it. Keep tokens out of the shared `.env.local`.
- `HA_DASHBOARD` picks the source file. The committed `dashboard.html` is a generic example; the owner's real dashboard is `home.html`, which git ignores and which may contain private names, so keep it out of commits.

**Pitfall:** `HA_URL` in `.env.local` points at the real Home Assistant. When you build against a test or mock server, set `HA_URL=...` explicitly on the command line, or the build will talk to the real server.

## Architecture

```
dashboard.html → build/dashboard-html.ts → build/normalize.ts normalize()
              → build/vite-plugin-dashboard.ts → virtual:dashboard {config, server, token, icons}
browser: src/main.ts → src/ha.ts (WebSocket) → src/widgets/ / src/views/browser.ts
```

`build/` is Node code that runs at build time; `src/` is browser code.

**Build-time compilation:**
- `build/dashboard-html.ts` parses the tags with htmlparser2.
  - `WIDGET_ATTRS` lists each widget tag's attributes; `satisfies WidgetFields` makes them match `WidgetOptions`. `ALLOWED_ATTRS` adds the non-widget tags.
  - `NUMBER_ATTRS` and `BOOLEAN_ATTRS` handle attribute types.
- `build/normalize.ts` validates and normalizes the parsed tags, so the browser gets only plain data.
  - Theme normalization.
  - Forecast rules.
  - `resolveLinks()`: link targets, default link names and icons, and each subview's `backlinks`/`back`.
  - `if="…"` conditions are parsed by `build/condition.ts` into `Condition` (or-of-and groups of `Comparison`s) and evaluated in the browser by `src/condition.ts`. `createWidget()` wraps a widget that has one (`conditional()` in `src/widgets/index.ts`): `display: none` while false, still updated while hidden.
- `build/vite-plugin-dashboard.ts` serves the `virtual:dashboard` module. It bundles the MDI icons the dashboard uses, and writes the rest as 128 on-demand shards to `mdi/`.

**Runtime:**
- `src/main.ts` is the composition root: app state (states, mounted widgets, connection), the `WidgetContext`, the status banner, connecting and rendering the current view.
  - `src/navigation.ts`: view lookup from the hash, the tab bar, subview back targets (`backTarget`, using `previousPath`).
  - `src/settings.ts`: the settings/login panel and theme picker; talks to main.ts through callbacks.
  - `src/storage.ts`: guarded localStorage and its keys.
  - `src/theme.ts`: `createTheme()` returns a controller (`setMode`, `stateChanged`).
- `src/ha.ts` is the WebSocket client. Commands and their results/events are typed (`HassCommand`, `CommandResults`, `SubscriptionEvents`), so `send()` and `subscribe()` return the right shapes.
  - auth, then `subscribe_events state_changed` (sent before `get_states`), then `get_states`.
  - Persistent subscriptions (e.g. `weather/subscribe_forecast`) are kept in a shared `subs` array and replayed on reconnect.
  - Heartbeat: a ping every 30s; no pong within 10s means a reconnect.
  - `unreachableHelp()` explains certificate and old-device problems.
- **Widgets:**
  - Each type is a factory in `FACTORIES` in `src/widgets/index.ts` that returns `{el, entities, update(changedId), destroy?}`. The factories live in `src/widgets/` (`base.ts`: frame and `entityWidget`; `entity.ts`, `weather.ts`, `cards.ts`).
  - `entityWidget(cfg, ctx, setup)` provides the standard card head, icon, name and state.
  - The tag name is the widget type.
  - Auto views (`type="auto"`, optionally limited with `domains=`) are rendered by `src/views/browser.ts`.
- **Adding a widget type** (the compiler flags each missing step):
  1. Add the name to `WIDGET_TYPES` in `src/widget-types.ts`. `DOMAIN_WIDGET` sets the default widget per domain.
  2. Add its options to `WidgetOptions` in `src/types.ts`.
  3. Add its attributes to `WIDGET_ATTRS` in `build/dashboard-html.ts`, and validation to `build/normalize.ts`.
  4. Add the factory to `src/widgets/` and `FACTORIES`.
  5. Add UI strings for both `en` and `fi` in `src/i18n.ts`.
- **Themes:**
  - `src/themes.ts` defines the theme variables (`THEME_VARS`). `src/theme.ts` writes them inline on `<html>`.
  - The modes `auto` (from `prefers-color-scheme`) and `sun` (from `sun.sun`) switch themes at runtime.
  - Each device remembers its own theme in localStorage under `ha_theme`.
  - The dark defaults live in `:root` in `src/style.css`.

## TypeScript

- Three projects: `tsconfig.app.json` (browser code in `src/`, DOM types, no Node), `tsconfig.node.json` (`vite.config.ts`, `build/`, `scripts/`, Node types, no DOM) and `tsconfig.test.json` (`tests/` and the test configs, both). The build-time project also checks the pure `src/` modules it imports (`types`, `themes`, `widget-types`, `icon-defaults`, `icon-shards`), so those must not use the DOM.
- Strict mode plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `noImplicitReturns`. Indexing gives `T | undefined`: check the value, or use `each()` from `src/dom.ts` for NodeLists. ESLint also runs typescript-eslint's type-checked rules (no floating promises, no unsafe `any`).
- Shared shapes live in `src/types.ts`: `DashboardConfig`, `ViewConfig`, `Views` (non-empty), `HassEntity`, and `RawNode` (parser output, `unknown` values that `build/normalize.ts` validates).
  - `WidgetOptions` maps each widget type to its options; `WidgetConfig` is the discriminated union over `type`, and `WidgetConfigOf<K>` (`Cfg<K>` in widgets) one member. `FACTORIES` is typed `{ [K in WidgetType]: Factory<K> }`, so each factory gets exactly its own config.
  - `Widget` and `WidgetContext` are in `src/widgets/base.ts`.
  - A new tag attribute goes in `WidgetOptions` and `WIDGET_ATTRS`.
- Imports use `.ts` extensions, and types are imported with `import type` (`verbatimModuleSyntax`). Node runs `scripts/check-es5.ts` directly (type stripping), so no enums or other syntax that needs a compiler.
- `t()` in `src/i18n.ts` only accepts known keys (`MessageKey`, from the English strings). For keys built at runtime, narrow with `hasKey()` first. A Finnish key that English lacks is a type error.

## Old-browser rules (runtime code in `src/`)

The target is iOS 9.3.5 Safari on an iPad 2. It has no CSS grid and does not trust the Let's Encrypt ISRG Root X1, so the iPad uses Home Assistant's plain-http LAN address.

**Code:**
- Keep the existing style: `var` and plain functions (lint allows them).
- Don't use `fetch`, `URL`, `Element.append/remove/closest`, `NodeList.forEach`, `Intl` or `CSS.escape`. Use the helpers in `src/dom.ts`.
- `just lint` enforces most of this. Add newly found unsupported methods to `no-restricted-syntax` in `eslint.config.js`. Polyfilled globals go in `settings.polyfills`.
- Parse dates by hand, as `parseIso` in `src/format.ts` does.

**CSS:**
- No flex `gap`.
- Grid only inside `@supports`, with a flexbox fallback; `src/layout.ts` picks between them at runtime.
- Colours must be CSS variables from `THEME_VARS`. PostCSS adds static fallbacks and `-webkit-` prefixes.

**Build:** `@vitejs/plugin-legacy` builds the old-browser bundle. A custom Babel pass (`legacyToES5` in `vite.config.ts`) and Terser with `ecma: 5` make sure it is ES5. `scripts/check-es5.ts` parses the legacy chunks and inline `nomodule` scripts in `dist/` with acorn (`ecmaVersion: 5`) and fails on anything newer.
