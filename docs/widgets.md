# Widgets

[← Second Wind](../README.md)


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

