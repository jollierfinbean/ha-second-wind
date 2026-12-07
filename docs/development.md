# Development

[← Second Wind](../README.md)

## How it works

```
dashboard.html ──build──▶ build/dashboard-html.ts (parse tags, check attributes)
                          build/normalize.ts      (validate, normalize)
                          └─▶ virtual:dashboard (plain data in the JS bundle)

browser:  src/main.ts ── src/ha.ts (WebSocket) ── src/widgets/ (render, update on state changes)
```

`build/` runs in Node at build time; `src/` runs in the browser.

| File | Purpose |
| --- | --- |
| `build/dashboard-html.ts` | Turns `dashboard.html` into data. Lists the allowed tags and attributes. |
| `build/normalize.ts` | Validates widgets, sizes, themes, links and templates. |
| `build/vite-plugin-dashboard.ts` | Provides the `virtual:dashboard` module, bundles icons, writes `mdi/` shards. |
| `src/types.ts` | Shared types: the dashboard config, the options of each widget type, Home Assistant states. |
| `src/main.ts` | Entry point: app state, connecting, rendering the current view. |
| `src/settings.ts`, `src/navigation.ts`, `src/storage.ts` | Settings panel, views and tabs, per-device settings. |
| `src/widgets/` | Every widget type. `index.ts` maps type names to factories (`FACTORIES`). |
| `src/widget-types.ts` | Widget type names and the default widget per domain. |
| `src/layout.ts` | Grid columns, spans and text fitting. |
| `src/ha.ts` | WebSocket client: auth, states, services, subscriptions, heartbeat, reconnect. Typed commands and events. |
| `src/themes.ts`, `src/theme.ts` | Theme definitions and runtime switching. |
| `src/icon-defaults.ts`, `src/icons.ts` | Default icons and SVG rendering. |
| `src/format.ts`, `src/i18n.ts` | State formatting and translations. |
| `src/style.css` | All styles. The dark theme is in `:root`. |
| `src/demo/` | The simulated Home Assistant for the demos. `HA_DEMO=1` builds swap `src/socket.ts` for `src/demo/socket.ts`. |

## Adding a widget type

1. Add the type name to `WIDGET_TYPES` in `src/widget-types.ts`.
2. Add its options to `WidgetOptions` in `src/types.ts`.
3. List its attributes in `WIDGET_ATTRS` in `build/dashboard-html.ts`, and validate them in
   `build/normalize.ts` if needed.
4. Write a factory in `src/widgets/` and register it in `FACTORIES` in `src/widgets/index.ts`. It
   gets the type's own config (`Cfg<"name">`) and returns `{ el, entities, update(changedId), destroy? }`.
   `entityWidget(cfg, ctx, setup)` handles the header, icon, name and state for you.
5. Add any UI text to both languages in `src/i18n.ts`.
6. Add it to `tests/e2e/dashboard.html` (with a state in `tests/e2e/states.ts`) and test it in
   `tests/e2e/widgets.spec.ts`.

The tag name is the type name. `just typecheck` tells you what is still missing: a type without
options, a factory or an attribute list does not compile.

## Tests

- **Unit tests** (`tests/unit`, Vitest, under a second): the dashboard compiler (the example
  dashboard's output as a snapshot, and the error message for each kind of mistake), state and
  date formatting, view navigation, and the translations. After an intended change to
  `dashboard.html` or the compiler, update the snapshot with `just test -u`.
- **Browser tests** (`tests/e2e`, Playwright): `tests/e2e/dashboard.html` in Chromium against a
  fake Home Assistant (`tests/e2e/mock-ha.ts`), which every test starts fresh. They cover the
  widgets and service calls, state updates, tabs, subviews and back buttons, the login and
  settings panel, themes, an unreachable server, and reconnecting. Each test runs twice: on the
  modern bundle and on the old-browser bundle. Run `npx playwright install chromium` once first.
- **Size budget:** `scripts/check-size.ts` fails the build if the JavaScript or CSS grows past its
  budget. The old-browser bundle has the tightest one, because the iPad 2 parses slowly.

`npm install` also enables a pre-commit hook (`.githooks/pre-commit`) that runs lint, the type
check and the unit tests. Dependabot opens weekly pull requests for dependency updates.

## Demo site

`scripts/build-site.ts` builds `dashboard.html` and the dashboards in `examples/` with
`HA_DEMO=1`, into `dist-site/` with an index page. In a demo build the page talks to a Home
Assistant simulated in the page (`src/demo/home.ts`) instead of a real one: it has every entity
the examples use, applies service calls, and changes over time. `HA_URL` and `HA_TOKEN` are
ignored, so nothing private gets in. The Pages workflow (`.github/workflows/pages.yml`) builds it
for every pull request and publishes it from `main`. A new example goes in `examples/` and in
`EXAMPLES` in the script; a unit test fails if the simulated home lacks one of its entities.

The tests run in a modern Chromium, so they can't catch everything iOS 9 lacks. Check bigger
changes on a real old device with `just preview`.

## Old-browser rules

The page has to run on iOS 9 Safari, so the runtime code (`src/`) follows some rules:

- The code is TypeScript. Vite strips the types, and Babel and core-js cover the rest of the syntax.
  The code style uses `var` and plain functions; lint allows both.
- Don't use `fetch`, `URL`, `Element.append/remove/closest`, `NodeList.forEach`, `Intl` or
  `CSS.escape`. `src/dom.ts` has small helpers instead.
- CSS has no flex `gap`, and grid only inside `@supports` with a flexbox fallback. Colours are CSS
  variables listed in `src/themes.ts`.

`just lint` checks most of these, along with type-aware TypeScript rules (floating promises, unsafe `any`): `eslint-plugin-compat` and `stylelint-no-unsupported-browser-features` compare APIs and CSS with the `browserslist` in `package.json`, and `eslint.config.js` bans the DOM methods those tools can't see. CI runs it on every push.

The build enforces the rest:
- `@vitejs/plugin-legacy` builds a separate bundle for old browsers.
- A Babel pass in `vite.config.ts` turns it into ES5.
- Terser minifies it with `ecma: 5`.
- PostCSS adds `-webkit-` prefixes and static colour fallbacks.
