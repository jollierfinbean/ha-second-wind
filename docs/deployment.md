# Deployment, security and troubleshooting

[← Second Wind](../README.md)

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

