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
   [Security](docs/deployment.md#security). Put it in `.env.local`:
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

When you're happy with it, [build and serve it](docs/deployment.md#deployment).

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
| `just test` | Unit tests (see [Tests](docs/development.md#tests)). |
| `just e2e` | Browser tests against a fake Home Assistant. |
| `just check` | Type-checks, runs the unit tests, builds, and checks that the old-browser bundle is plain ES5 and within its size budget. GitHub Actions runs the same check. |
| `just preview` | Builds and serves `dist/`. Use this to test on old devices. |
| `just site` | Builds the example dashboards as demos into `dist-site/` (the GitHub Pages site) and serves it. |
| `just clean` | Removes the build output. |

Without just, use `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run check` and `npm run preview`.

## Documentation

- [Writing a dashboard](docs/dashboard.md): views, layout, conditions, icons, themes, languages and several dashboards
- [Widgets](docs/widgets.md): every tag and its attributes
- [Deployment](docs/deployment.md): serving the build, security and troubleshooting
- [Development](docs/development.md): how it works, adding a widget type, tests, the demo site and the old-browser rules

## License

[MIT](LICENSE). Icons: [Material Design Icons](https://github.com/Templarian/MaterialDesign) (Apache-2.0).
