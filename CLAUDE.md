# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Second Wind (`ha-second-wind`) is a Home Assistant dashboard for old wall tablets (iOS 9+, Android 4.4+).
You write the dashboard as tags in `dashboard.html`, and Vite compiles it into a static site with ES5 JavaScript.
English is the primary language for UI, code, comments and docs; Finnish is an optional translation (`language="fi"`).

## Commands

```sh
just setup          # npm install + create .env.local from .env.example
just dev            # vite dev server (--host, port 5173)
just build          # dashboard.html → dist/   (just build tablet.html dist-tablet)
just lint           # eslint (eslint-plugin-compat + banned DOM methods) + stylelint (unsupported CSS)
just check          # build + scripts/check-es5.mjs (what GitHub Actions runs)
just preview        # build, then serve dist/ on port 4173 (--host, for testing on real devices)
just deploy [dest]  # build + rsync dist/ to HA_DEPLOY or a given path/user@host:path
```

There are no tests. To check a change, run `just lint` and `just check` (CI runs both): errors in `dashboard.html` (unknown tags or attributes, bad entity IDs, missing link targets) fail the build with a line number. Then load the page.

Settings come from `.env.local`, which git ignores:
- `HA_TOKEN` is embedded in the bundle.
- `HA_URL` overrides `server=` from the dashboard file.
- `HA_DASHBOARD` picks the source file. The committed `dashboard.html` is a generic example; the owner's real dashboard is `home.html`, which git ignores and which may contain private names, so keep it out of commits.
- `HA_DEPLOY` is the deploy target.

**Pitfall:** `HA_URL` in `.env.local` points at the real Home Assistant. When you build against a test or mock server, set `HA_URL=...` explicitly on the command line, or the build will talk to the real server.

## Architecture

```
dashboard.html → dashboard-html.js → src/config.js normalize()
              → vite-plugin-dashboard.js → virtual:dashboard {config, server, token, icons}
browser: src/main.js → src/ha.js (WebSocket) → src/widgets.js / src/views/browser.js
```

**Build-time compilation:**
- `dashboard-html.js` parses the tags with htmlparser2.
  - `ALLOWED_ATTRS` is the allowlist of tags and attributes.
  - `NUMBER_ATTRS` and `BOOLEAN_ATTRS` handle attribute types.
- `src/config.js` validates and normalizes the parsed tags. It runs at build time, so the browser gets only plain data.
  - Theme normalization.
  - Forecast rules.
  - `resolveLinks()`: link targets, default link names and icons, and each subview's `backlinks`/`back`.
- `vite-plugin-dashboard.js` serves the `virtual:dashboard` module. It bundles the MDI icons the dashboard uses, and writes the rest as 128 on-demand shards to `mdi/`.

**Runtime:**
- `src/main.js` handles views and tabs (hash routing), subview back navigation (`previousPath`, `backTarget`), the settings/login panel, the status banner and theme selection.
- `src/ha.js` is the WebSocket client:
  - auth, then `subscribe_events state_changed` (sent before `get_states`), then `get_states`.
  - Persistent subscriptions (e.g. `weather/subscribe_forecast`) are kept in a shared `subs` array and replayed on reconnect.
  - Heartbeat: a ping every 30s; no pong within 10s means a reconnect.
  - `unreachableHelp()` explains certificate and old-device problems.
- **Widgets:**
  - Each type is a factory in `FACTORIES` in `src/widgets.js` that returns `{el, entities, update(changedId), destroy?}`.
  - `entityWidget(cfg, ctx, setup)` provides the standard card head, icon, name and state.
  - The tag name is the widget type.
  - Auto views (`type="auto"`, optionally limited with `domains=`) are rendered by `src/views/browser.js`.
- **Adding a widget type** touches four files:
  1. Add the factory to `FACTORIES` in `src/widgets.js`.
  2. Add the name to `WIDGET_TYPES` in `src/widget-types.js`. `DOMAIN_WIDGET` sets the default widget per domain.
  3. Add its attributes to `ALLOWED_ATTRS` in `dashboard-html.js`, and validation to `src/config.js`.
  4. Add UI strings for both `en` and `fi` in `src/i18n.js`.
- **Themes:**
  - `src/themes.js` defines the theme variables (`THEME_VARS`). `src/theme.js` writes them inline on `<html>`.
  - The modes `auto` (from `prefers-color-scheme`) and `sun` (from `sun.sun`) switch themes at runtime.
  - Each device remembers its own theme in localStorage under `ha_theme`.
  - The dark defaults live in `:root` in `src/style.css`.

## Old-browser rules (runtime code in `src/`)

The target is iOS 9.3.5 Safari on an iPad 2. It has no CSS grid and does not trust the Let's Encrypt ISRG Root X1, so the iPad uses Home Assistant's plain-http LAN address.

**JavaScript:**
- Use `var` and plain functions.
- Don't use `fetch`, `URL`, `Element.append/remove/closest`, `NodeList.forEach`, `Intl` or `CSS.escape`. Use the helpers in `src/dom.js`.
- `just lint` enforces most of this. Add newly found unsupported methods to `no-restricted-syntax` in `eslint.config.js`. Polyfilled globals go in `settings.polyfills`.
- Parse dates by hand, as `parseIso` in `src/format.js` does.

**CSS:**
- No flex `gap`.
- Grid only inside `@supports`, with a flexbox fallback; `src/layout.js` picks between them at runtime.
- Colours must be CSS variables from `THEME_VARS`. PostCSS adds static fallbacks and `-webkit-` prefixes.

**Build:** `@vitejs/plugin-legacy` builds the old-browser bundle. A custom Babel pass (`legacyToES5` in `vite.config.js`) and Terser with `ecma: 5` make sure it is ES5. `scripts/check-es5.mjs` parses the legacy chunks and inline `nomodule` scripts in `dist/` with acorn (`ecmaVersion: 5`) and fails on anything newer.
