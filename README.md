# Second Wind

[![Build](https://github.com/jollierfinbean/ha-second-wind/actions/workflows/build.yml/badge.svg)](https://github.com/jollierfinbean/ha-second-wind/actions/workflows/build.yml)

Second Wind is a lightweight Home Assistant dashboard for wall tablets and old devices. It runs on iOS 9+
(the first iPad Air / iPad mini 2) and Android 4.4+, where the official Home Assistant frontend
no longer loads.

- **You write the dashboard as HTML-like tags** in `dashboard.html`. There's no YAML and no UI editor.
- **The build turns the tags into a static page.** Mistakes stop the build with a line number.
- **Live updates** come over Home Assistant's WebSocket API.
- **Icons** are Material Design Icons. **Themes:** dark, light and black, plus your own.
- **Languages:** English, with Finnish as an optional translation.

![Widgets: clock, weather with forecast, lights, climate, covers, media, sensors](docs/screenshot.png)

**[Try the examples](https://jollierfinbean.github.io/ha-second-wind/)** in your browser. They run
against a simulated Home Assistant, so the lights, locks and scenes respond as they would at home.

## Quick start

You need [Node.js](https://nodejs.org/) 22.22+ or 24.15+ and a Home Assistant instance.

```sh
npm install
cp .env.example .env.local
```

1. **Create a token.** In Home Assistant, open your profile, go to **Security** and create a
   **Long-lived access token**. A dedicated non-admin user is best; see
   [Security](#security). Put it in `.env.local`:
   ```sh
   HA_TOKEN=eyJ0eXAiOiJKV1Qi...
   ```
2. **Point the dashboard at Home Assistant.** In `dashboard.html`, set the server address:
   ```html
   <dashboard title="Home" server="http://homeassistant.local:8123">
   ```
   `HA_URL=` in `.env.local` overrides it, which is handy when you don't want the address in the
   file.
3. **Start the dev server:**
   ```sh
   npm run dev
   ```
   Open the URL it prints. `--host` is on, so phones and tablets on your network can open it too.
   The page reloads every time you save `dashboard.html`.
4. **Replace the example entities with your own.** Entity IDs are listed in Home Assistant under
   **Developer tools → States**. Without a `dashboard.html` the page shows every entity, with
   search.

When you're happy with it, [build and serve it](#deployment).

With [just](https://github.com/casey/just) installed, the common commands have shortcuts. Run
`just` to list them:

| Command | What it does |
| --- | --- |
| `just setup` | `npm install`, and creates `.env.local` from the example. |
| `just dev` | Dev server with live reload (modern browsers only). |
| `just demo [file]` | Dev server against a simulated Home Assistant, no server or token needed. |
| `just build` | Production build into `dist/`, including the old-browser bundle. |
| `just build hallway.html dist-hallway` | Builds another dashboard file into another folder. |
| `just lint` | Flags browser APIs and CSS that old browsers don't support. |
| `just typecheck` | Type-checks the TypeScript. |
| `just test` | Unit tests (see [Tests](#tests)). |
| `just e2e` | Browser tests against a fake Home Assistant. |
| `just check` | Type-checks, runs the unit tests, builds, and checks that the old-browser bundle is plain ES5 and within its size budget. GitHub Actions runs the same check. |
| `just preview` | Builds and serves `dist/`. Use this to test on old devices. |
| `just site` | Builds the example dashboards as demos into `dist-site/` (the GitHub Pages site) and serves it. |
| `just clean` | Removes the build output. |

Without just, use `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run check` and `npm run preview`.

## Writing a dashboard

A minimal dashboard:

```html
<dashboard title="Home" server="http://homeassistant.local:8123" theme="dark">
  <clock width="2" height="2" />
  <weather entity="weather.home" width="2" forecast="daily" />

  <heading>Living room</heading>
  <light entity="light.living_room" name="Ceiling" />
  <toggle entity="switch.coffee_maker" />
  <climate entity="climate.floor_heating" />
  <sensor entity="sensor.living_room_temperature" name="Temperature" digits="1" />
</dashboard>
```

Some rules:

- Each widget is one tag. Its `entity="…"` attribute is the Home Assistant entity ID.
- Tags may be self-closing (`<light … />`). Tags that need text have content:
  `<button …>Start</button>`, `<heading>…</heading>`.
- `name="…"` overrides the entity's name and `icon="…"` its icon. `header="false"` hides the card's
  title row (icon, name and state), leaving only its content.
- HTML comments work, so you can comment widgets out.
- The doc comment at the top of `dashboard.html` is a compact reference of every tag.

### Views (tabs)

Widgets placed directly inside `<dashboard>` make a single page. For several pages, wrap them in
`<view>` tags. A tab bar appears when there is more than one view.

```html
<dashboard title="Home">
  <view title="Home" icon="mdi:home" path="home">
    …widgets…
  </view>
  <view title="Lights" icon="mdi:lightbulb" path="lights" type="auto" domains="light, switch" />
</dashboard>
```

- `path` sets the URL fragment (`#lights`), so a tablet can open a specific view directly.
- `subview` hides a view from the tab bar. You open it from a `<link>`, and it shows a back button
  instead of tabs.
- `type="auto"` lists every entity with a search box. `domains` limits it to some domains.
- `columns` on `<dashboard>` or `<view>` fixes the number of columns.

### Links and subviews

A house with many rooms doesn't fit on one screen. A common pattern is an overview with one link
card per room, where each room is a subview:

```html
<view title="Home" icon="mdi:home" path="home">
  <link to="living-room" entity="climate.living_room" />
  <link to="kitchen" />
</view>

<view title="Living room" icon="mdi:sofa" path="living-room" subview>
  …widgets…
</view>
```

- `<link to="path">` opens that view. By default it takes the view's title and icon.
  `entity="…"` also shows that entity's state on the card, for example a room's temperature.
- `<link href="https://…">` opens a web page instead.
- A subview's back button returns to the view you came from. The build finds every view that links
  to a subview (its backlinks); if you opened the subview directly by URL, the back button goes to
  the first of those. `back="path"` fixes the target.
- Mistakes stop the build: a link to a view that doesn't exist, `back` on a view that isn't a
  subview, or a dashboard where every view is a subview.

### Layout and sizes

Widgets flow into a grid of columns. The column count is however many ~220 px columns fit, unless
`columns` sets it.

- `width="2"` spans 2 columns and `height="2"` spans 2 rows (a row is about 96 px). Both go from 1
  to 12. On narrow screens a width is capped to the columns available.
- `<heading>` always takes a full row.
- `<row>` and `<column>` stack widgets inside one grid area. A child's `width` (in a row) or
  `height` (in a column) sets its share of the space.

```html
<row width="2">
  <sensor entity="sensor.indoor_temperature" name="In" />
  <sensor entity="sensor.outdoor_temperature" name="Out" />
</row>
<column height="2">
  <toggle entity="switch.fan" />
  <toggle entity="switch.heater" />
</column>
```

### Showing widgets only sometimes

`if="…"` shows a widget only while a condition holds, for example the washing machine while it
runs, or a warning while a door is open. It works on every widget, `<heading>`, `<row>` and
`<column>`.

```html
<sensor entity="sensor.washer_remaining" if="binary_sensor.washing_machine" />
<heading if="lock.front_door == unlocked">Front door is unlocked</heading>
<media entity="media_player.tv" if="media_player.tv in playing, paused" />
<card if="sensor.outdoor_temperature < -15 and binary_sensor.someone_home">Very cold!</card>
<toggle entity="switch.sauna_light" if="climate.sauna.current_temperature >= 60" />
```

- An entity alone means "is on".
- `==` and `!=` compare the state as text. `in a, b` and `not in a, b` match any of several
  values. Put a value in quotes if it has spaces: `if='weather.home == "partly cloudy"'`.
- `<`, `>`, `<=` and `>=` compare numbers. They are false for a state that isn't a number, such
  as `unavailable`.
- `entity.attribute` (e.g. `climate.sauna.current_temperature`) compares an attribute instead
  of the state.
- Join tests with `and` and `or`. `and` binds tighter, and there are no parentheses.
- A test on an entity or attribute that doesn't exist is false, even with `!=`.
- A hidden widget takes no space, so the widgets after it move. On a wall tablet that can look
  jumpy: put conditional widgets at the end of a section or in a row of their own.
- For more complex conditions, make a
  [template binary sensor](https://www.home-assistant.io/integrations/template/) in Home
  Assistant and use it here: `if="binary_sensor.show_sauna"`.
- Mistakes stop the build with the line number.

### Widgets

| Tag | For | Extra attributes |
| --- | --- | --- |
| `<light entity>` | Lights: toggle and brightness slider | `slider="false"` |
| `<toggle entity>` | switch, fan, input_boolean, automation… | |
| `<sensor entity>` | A big value | `digits="1"`: decimals |
| `<button entity>Text</button>` | Runs a script, scene or button | `service`, `data-*` |
| `<cover entity>` | Blinds, garage doors: ↑ ■ ↓ | |
| `<lock entity>` | Lock and unlock | |
| `<climate entity>` | Target temperature − / + | `step="0.5"` |
| `<media entity>` | Media player controls | |
| `<weather entity>` | Temperature, conditions, humidity, wind | `forecast`, `count` |
| `<forecast entity>` | A forecast card | `forecast`, `count` |
| `<sun entity="sun.sun">` | Big sun or moon icon and the next sunrise or sunset | |
| `<entity entity>` | State only, no controls | |
| `<entities title>` | A list of entities | `<item entity name icon />` children |
| `<link to>` | Opens another view (or `href` for a URL) | `entity`, `href` |
| `<action service>Text</action>` | Calls any service | `entity`, `data-*`, `data` |
| `<heading>Text</heading>` | Section heading | |
| `<clock>` | Time and date | `seconds`, `date="false"` |
| `<card>` | Free-form HTML with live values | `digits` |

**Lights, switches, scenes and actions** react to a tap anywhere on the card, which makes them easy
to hit on a wall tablet.

**Forecasts** need a `weather.*` entity. `forecast` is `daily`, `hourly`, `twice_daily` or `auto`
(the default: whatever the weather service provides). Items that don't fit the card's width are
left out, and `count` caps how many are shown. A `<weather>` card with a forecast defaults to 3 rows
tall and a `<forecast>` card to 2.

```html
<weather entity="weather.home" width="2" forecast="daily" />
<forecast entity="weather.home" width="2" forecast="hourly" count="8" />
```

**Actions** call any Home Assistant service. `data-*` attributes become service data: numbers and
`true`/`false` are typed automatically. `data='{"json": "object"}'` also works.

```html
<action service="light.turn_off" data-entity_id="all" icon="mdi:lightbulb-off">All lights off</action>
<action service="script.turn_on" entity="script.good_night">Good night</action>
<button entity="scene.movie_night">Start</button>
```

**Lists** show many entities in one card:

```html
<entities title="Doors" width="2">
  <item entity="binary_sensor.front_door" />
  <item entity="binary_sensor.balcony_door" name="Balcony" />
</entities>
```

**Free-form cards** take any HTML. `{{ entity_id }}` shows a live state and
`{{ entity_id.attribute }}` an attribute. Values are inserted as text, never as HTML. Use the
classes `big` and `muted` for styling.

```html
<card width="2" name="Energy" icon="mdi:flash">
  <div class="big">{{ sensor.power }} W</div>
  <div class="muted">Today {{ sensor.energy_today }} kWh</div>
</card>
```

### Icons

Icons are [Material Design Icons](https://pictogrammers.com/library/mdi/), the same set Home
Assistant uses. Write the icon name as `icon="mdi:sofa"`. A misspelled name stops the build, and
an emoji works too.

Without an `icon`, an entity uses the icon set for it in Home Assistant. Failing that, it gets a
default for its domain, device class and state, just like in Home Assistant.

### Themes

```html
<dashboard theme="sun" light-theme="light" dark-theme="black">
```

- **Built in:** `dark` (the default), `light`, and `black` (pure black, for OLED tablets).
- **`auto`** follows the device's light/dark setting. It needs iOS 13 or newer; older devices stay dark.
- **`sun`** is light while the sun is up. It works on every device, which makes it a good fit for wall
  tablets.
- **Per device:** each device can pick its own theme in ⚙ settings.

To make your own theme, start from a built-in one and override some colours:

```html
<theme name="ocean" base="black" accent="#38bdf8" accent-soft="rgba(56, 189, 248, .16)" />
```

The variables are `bg`, `bg-glow`, `card`, `card-border`, `shadow`, `radius`, `text`, `muted`,
`faint`, `control`, `control-active`, `track`, `badge`, `accent`, `light`, `heat`, `cover`,
`media` and `alert` (each colour also has a `-soft` variant for backgrounds), and `ok`, `err`,
`warn`. Their dark values are in `:root` in `src/style.css`.

Browsers without CSS variable support always show the dark theme. That means some Android 4.4
WebViews; iOS 9.3+ and Chrome 49+ are fine.

### Language

The UI is in English. Set `language="fi"` on `<dashboard>` for Finnish. Entity names come from
Home Assistant (or `name="…"`) and are not translated.

Times use the 24-hour clock (15:05). `time-format="12h"` on `<dashboard>` switches to 3:05 PM,
for the clock, sunrise and sunset, timestamps and the hourly forecast (3 PM). English dates are
already in US order (Sunday, Dec 6, 2026).

### Several dashboards

Build a different file for each device:

```sh
HA_DASHBOARD=hallway.html npm run build -- --outDir dist-hallway
```

With several tablets, give each its own settings (dashboard file, token, server) in
`.env.<name>.local`, which git ignores. Vite reads it when you pass `--mode <name>`:

```sh
# .env.hallway.local
HA_DASHBOARD=hallway.html
HA_TOKEN=...
HA_URL=http://homeassistant.local:8123
```

```sh
just dev hallway          # dev server for that tablet
just build-for hallway    # builds into dist-hallway/
```

Keep the token out of the shared `.env.local`, or every dashboard will embed it. Each tablet can
then have its own, restricted token.

## Deployment

`npm run build` produces `dist/`, a folder of static files with relative paths. Serve it from any
web server and copy it there however you like (`rsync`, `scp`, a mounted share…). The easiest place
is Home Assistant itself: copy the contents of `dist/` to `/config/www/dashboard/`.

The page is then at `http://homeassistant.local:8123/local/dashboard/index.html`. If `www/`
didn't exist before, restart Home Assistant once.

Copy the whole folder, including `mdi/`. It holds the icons that are loaded only when needed.

On the tablet, open the page and use **Add to Home Screen** for a full-screen dashboard.

Things to know:

- The page can't be opened from disk (`file://`); it has to be served over HTTP.
- A page served over `https` can only connect to an `https` Home Assistant.
- Test old-device support with `npm run build && npm run preview`. `npm run dev` doesn't build the
  old-browser bundle.

## Security

The token in `.env.local` is built into the page, so devices connect without asking for it.
**Anyone who can load the page can read that token**, and files in Home Assistant's `/local/`
folder are served without a login. So:

- Create a separate **non-admin** Home Assistant user for the dashboard and use its token.
- Keep the page reachable only from your own network or VPN.
- Never commit `.env.local`. It is already in `.gitignore`.

To avoid embedding a token at all, leave `HA_TOKEN` empty. Each device then asks for a token once
and saves it in its local storage. A device can also override an embedded token in ⚙ settings.

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| The build fails with `dashboard.html:12: …` | Fix that line. The message says what's wrong, for example an unclosed tag or a misspelled attribute. |
| A card says *Not found: light.x* | The entity ID doesn't exist. Check **Developer tools → States**. |
| A weather card shows only text | The entity is a sensor (`sensor.…_weather`). Use the `weather.*` entity. |
| A red banner says *Authentication failed* | The token is wrong or was deleted. Make a new one. |
| The status dot stays yellow or red | The server address is wrong, Home Assistant is unreachable, or an https page is trying to reach an http server. |
| "Can't reach … – retrying" only on an old iPad or phone (tap **Details**) | It doesn't trust Home Assistant's https certificate. Let's Encrypt needs iOS 10+ or Android 7.1+. Use Home Assistant's local http address for that device, either in ⚙ settings or in a build for it: `HA_URL=http://192.168.1.10:8123 just build`. |
| A blank page on an old device | You opened `npm run dev`. Use a build (`npm run preview`). |

The small dot in the top-right corner shows the connection state: green means connected. The page
pings Home Assistant every 30 seconds and whenever it becomes visible again, for example when a
tablet wakes up. If no answer comes within 10 seconds, it reconnects. Tap ⚙
for settings: server, token and theme.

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

### Adding a widget type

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

### Tests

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

### Demo site

`scripts/build-site.ts` builds `dashboard.html` and the dashboards in `examples/` with
`HA_DEMO=1`, into `dist-site/` with an index page. In a demo build the page talks to a Home
Assistant simulated in the page (`src/demo/home.ts`) instead of a real one: it has every entity
the examples use, applies service calls, and changes over time. `HA_URL` and `HA_TOKEN` are
ignored, so nothing private gets in. The Pages workflow (`.github/workflows/pages.yml`) builds it
for every pull request and publishes it from `main`. A new example goes in `examples/` and in
`EXAMPLES` in the script; a unit test fails if the simulated home lacks one of its entities.

The tests run in a modern Chromium, so they can't catch everything iOS 9 lacks. Check bigger
changes on a real old device with `just preview`.

### Old-browser rules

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

## License

[MIT](LICENSE). Icons: [Material Design Icons](https://github.com/Templarian/MaterialDesign) (Apache-2.0).
