# Writing a dashboard

[← Second Wind](../README.md)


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

Every widget is one tag; the [Widgets](widgets.md) page lists them all.

## Views (tabs)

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

## Links and subviews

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

## Layout and sizes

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

## Showing widgets only sometimes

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

## Icons

Icons are [Material Design Icons](https://pictogrammers.com/library/mdi/), the same set Home
Assistant uses. Write the icon name as `icon="mdi:sofa"`. A misspelled name stops the build, and
an emoji works too.

Without an `icon`, an entity uses the icon set for it in Home Assistant. Failing that, it gets a
default for its domain, device class and state, just like in Home Assistant.

## Themes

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

## Language

The UI is in English. Set `language="fi"` on `<dashboard>` for Finnish. Entity names come from
Home Assistant (or `name="…"`) and are not translated.

Times use the 24-hour clock (15:05). `time-format="12h"` on `<dashboard>` switches to 3:05 PM,
for the clock, sunrise and sunset, timestamps and the hourly forecast (3 PM). English dates are
already in US order (Sunday, Dec 6, 2026).

## Several dashboards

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

