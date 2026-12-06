// UI strings. English is the primary language; other languages are optional translations.
// Missing keys in a translation fall back to English. Placeholders: {0}, {1}, …

var EN = {
    // Login / header
    "login.title": "Connect",
    "login.help": "Create a <b>long-lived access token</b> in Home Assistant (Profile → Security → Long-lived access tokens) and paste it below. The token is stored only in this browser's localStorage.",
    "login.url": "URL",
    "login.token": "Access token",
    "login.connect": "Connect",
    "login.forget": "Forget token on this device",
    "settings.title": "Settings",
    "settings.close": "Close",
    "settings.embedded": "Using the token built into this page. Enter a token to override it on this device.",
    "settings.theme": "Theme on this device",
    "theme.default": "Dashboard default ({0})",
    "theme.auto": "Follow device (light/dark)",
    "theme.sun": "Follow the sun",
    "theme.dark": "Dark",
    "theme.light": "Light",
    "theme.black": "Black",
    "login.missing": "Enter the URL and token.",
    "login.failed": "Login failed: {0}",

    // Connection status
    "status.disconnected": "Not connected",
    "status.connecting": "Connecting…",
    "status.connected": "Connected",
    "status.connectedVersion": "Connected (HA {0})",
    "status.reconnecting": "Connection lost – reconnecting…",
    "status.unreachable": "Can't reach {0} – retrying…",
    "banner.details": "Details",
    "nav.back": "Back",
    "help.unreachable": "Check that the address is right, and that Home Assistant is running and reachable from this device.",
    "help.certificate": "Older devices (iOS 9 and older, Android 7.0 and older) do not trust many current https certificates, such as Let's Encrypt. On such a device, use Home Assistant's local http address instead, e.g. http://192.168.1.10:8123.",
    "help.oldDevice": "This device ({0}) is probably too old to trust the server's https certificate.",
    "err.mixedContent": "This page is loaded over https, so it cannot connect to an http address. Use Home Assistant's https address, or load this page over http.",
    "status.authFailed": "Authentication failed",
    "status.serviceFailed": "Service call failed: {0}",

    // Errors
    "err.invalidUrl": "Invalid URL: {0}",
    "err.urlScheme": "URL must start with https:// or http://",
    "err.notConnected": "Not connected",
    "err.closed": "Connection closed",
    "err.unknown": "unknown error",
    "err.invalidToken": "invalid token",
    "err.network": "Network error",
    "err.unknownWidget": "Unknown widget type: {0}",

    // Views
    "view.empty": "This view has no widgets.",
    "browser.search": "Search by name or entity_id…",
    "browser.allDomains": "All domains",
    "browser.noMatches": "No matches.",
    "browser.loading": "Loading…",

    // Widgets
    "w.toggle": "Toggle",
    "w.run": "Run",
    "w.activate": "Activate",
    "w.lock": "Lock",
    "w.unlock": "Unlock",
    "w.notFound": "Not found",
    "w.notFoundId": "Not found: {0}",
    "w.humidity": "humidity {0} %",
    "w.wind": "wind {0} {1}",
    "w.sunSets": "Sets {0}",
    "w.sunRises": "Rises {0}",
    "w.action": "Action",
    "w.error": "Error",

    // Entity states (raw HA states not listed here are shown as-is)
    "state.on": "On",
    "state.off": "Off",
    "state.open": "Open",
    "state.opening": "Opening",
    "state.closed": "Closed",
    "state.closing": "Closing",
    "state.locked": "Locked",
    "state.unlocked": "Unlocked",
    "state.locking": "Locking",
    "state.unlocking": "Unlocking",
    "state.jammed": "Jammed",
    "state.home": "Home",
    "state.not_home": "Away",
    "state.playing": "Playing",
    "state.paused": "Paused",
    "state.idle": "Idle",
    "state.standby": "Standby",
    "state.heat": "Heat",
    "state.cool": "Cool",
    "state.heat_cool": "Heat/Cool",
    "state.auto": "Auto",
    "state.dry": "Dry",
    "state.fan_only": "Fan only",
    "state.above_horizon": "Above horizon",
    "state.below_horizon": "Below horizon",
    "state.unavailable": "Unavailable",
    "state.unknown": "Unknown",

    // Weather conditions
    "weather.clear-night": "Clear",
    "weather.cloudy": "Cloudy",
    "weather.exceptional": "Exceptional",
    "weather.fog": "Fog",
    "weather.hail": "Hail",
    "weather.lightning": "Lightning",
    "weather.lightning-rainy": "Thunderstorm",
    "weather.partlycloudy": "Partly cloudy",
    "weather.pouring": "Pouring",
    "weather.rainy": "Rainy",
    "weather.snowy": "Snowy",
    "weather.snowy-rainy": "Sleet",
    "weather.sunny": "Sunny",
    "weather.windy": "Windy",
    "weather.windy-variant": "Windy and cloudy",

    // Dates
    "date.weekdays": "Sunday,Monday,Tuesday,Wednesday,Thursday,Friday,Saturday",
    "date.months": "Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec",
    "date.format": "{weekday}, {month} {day}, {year}",
    "number.decimal": ".",
    "date.short": "{month} {day}",
    "date.weekdaysShort": "Sun,Mon,Tue,Wed,Thu,Fri,Sat",
    "forecast.today": "Today",
    "forecast.night": "Night",
    "forecast.none": "No forecast available",
    "date.today": "Today {0}",
    "date.yesterday": "Yesterday {0}",

    // Binary sensor states by device class
    "bs.open": "Open",
    "bs.closed": "Closed",
    "bs.detected": "Detected",
    "bs.clear": "Clear",
    "bs.wet": "Wet",
    "bs.dry": "Dry",
    "bs.problem": "Problem",
    "bs.ok": "OK",
    "bs.unsafe": "Unsafe",
    "bs.safe": "Safe",
    "bs.low": "Low",
    "bs.normal": "Normal",
    "bs.connected": "Connected",
    "bs.disconnected": "Disconnected",
    "bs.running": "Running",
    "bs.notRunning": "Not running",
};

export type MessageKey = keyof typeof EN;
export type LanguageCode = "en" | "fi";

// Translations may leave keys out (English is used); a key English does not have is a type error.
var FI: Partial<Record<MessageKey, string>> = {
    "login.title": "Yhdistä",
    "login.help": "Luo Home Assistantissa <b>pitkäikäinen käyttöoikeustunnus</b> (Profiili → Turvallisuus → Long-lived access tokens) ja liitä se alle. Tunnus tallennetaan vain tämän selaimen localStorageen.",
    "login.url": "Osoite",
    "login.token": "Access token",
    "login.connect": "Yhdistä",
    "login.forget": "Unohda token tällä laitteella",
    "settings.title": "Asetukset",
    "settings.close": "Sulje",
    "settings.embedded": "Käytössä on sivuun rakennettu token. Syötä token, jos haluat ohittaa sen tällä laitteella.",
    "settings.theme": "Teema tällä laitteella",
    "theme.default": "Dashboardin oletus ({0})",
    "theme.auto": "Laitteen mukaan (vaalea/tumma)",
    "theme.sun": "Auringon mukaan",
    "theme.dark": "Tumma",
    "theme.light": "Vaalea",
    "theme.black": "Musta",
    "login.missing": "Anna osoite ja token.",
    "login.failed": "Kirjautuminen epäonnistui: {0}",

    "status.disconnected": "Ei yhteyttä",
    "status.connecting": "Yhdistetään…",
    "status.connected": "Yhdistetty",
    "status.connectedVersion": "Yhdistetty (HA {0})",
    "status.reconnecting": "Yhteys katkesi – yhdistetään uudelleen…",
    "status.unreachable": "Ei yhteyttä palvelimeen {0} – yritetään uudelleen…",
    "banner.details": "Lisätiedot",
    "nav.back": "Takaisin",
    "help.unreachable": "Tarkista, että osoite on oikein ja että Home Assistant on käynnissä ja tavoitettavissa tältä laitteelta.",
    "help.certificate": "Vanhat laitteet (iOS 9 ja vanhemmat, Android 7.0 ja vanhemmat) eivät luota moniin nykyisiin https-varmenteisiin, kuten Let's Encryptiin. Käytä sellaisella laitteella Home Assistantin paikallista http-osoitetta, esim. http://192.168.1.10:8123.",
    "help.oldDevice": "Tämä laite ({0}) on luultavasti liian vanha luottamaan palvelimen https-varmenteeseen.",
    "err.mixedContent": "Tämä sivu on ladattu https-yhteydellä, joten se ei voi yhdistää http-osoitteeseen. Käytä Home Assistantin https-osoitetta tai lataa tämä sivu http-yhteydellä.",
    "status.authFailed": "Tunnistus epäonnistui",
    "status.serviceFailed": "Palvelukutsu epäonnistui: {0}",

    "err.invalidUrl": "Virheellinen osoite: {0}",
    "err.urlScheme": "Osoitteen pitää alkaa https:// tai http://",
    "err.notConnected": "Ei yhteyttä",
    "err.closed": "Yhteys suljettu",
    "err.unknown": "tuntematon virhe",
    "err.invalidToken": "virheellinen token",
    "err.network": "Verkkovirhe",
    "err.unknownWidget": "Tuntematon widget-tyyppi: {0}",

    "view.empty": "Näkymässä ei ole widgettejä.",
    "browser.search": "Hae nimellä tai entity_id:llä…",
    "browser.allDomains": "Kaikki domainit",
    "browser.noMatches": "Ei osumia.",
    "browser.loading": "Ladataan…",

    "w.toggle": "Vaihda tila",
    "w.run": "Suorita",
    "w.activate": "Aktivoi",
    "w.lock": "Lukitse",
    "w.unlock": "Avaa",
    "w.notFound": "Ei löydy",
    "w.notFoundId": "Ei löydy: {0}",
    "w.humidity": "kosteus {0} %",
    "w.wind": "tuuli {0} {1}",
    "w.sunSets": "Laskee {0}",
    "w.sunRises": "Nousee {0}",
    "w.action": "Toiminto",
    "w.error": "Virhe",

    "state.on": "Päällä",
    "state.off": "Pois",
    "state.open": "Auki",
    "state.opening": "Aukeaa",
    "state.closed": "Kiinni",
    "state.closing": "Sulkeutuu",
    "state.locked": "Lukittu",
    "state.unlocked": "Auki",
    "state.locking": "Lukitaan",
    "state.unlocking": "Avataan",
    "state.jammed": "Jumissa",
    "state.home": "Kotona",
    "state.not_home": "Poissa",
    "state.playing": "Toistaa",
    "state.paused": "Tauolla",
    "state.idle": "Valmiustila",
    "state.standby": "Valmiustila",
    "state.heat": "Lämmitys",
    "state.cool": "Jäähdytys",
    "state.heat_cool": "Lämmitys/jäähdytys",
    "state.auto": "Auto",
    "state.dry": "Kuivaus",
    "state.fan_only": "Tuuletus",
    "state.above_horizon": "Päivä",
    "state.below_horizon": "Yö",
    "state.unavailable": "Ei saatavilla",
    "state.unknown": "Tuntematon",

    "weather.clear-night": "Selkeää",
    "weather.cloudy": "Pilvistä",
    "weather.exceptional": "Poikkeuksellinen",
    "weather.fog": "Sumua",
    "weather.hail": "Raekuuroja",
    "weather.lightning": "Ukkosta",
    "weather.lightning-rainy": "Ukkosta ja sadetta",
    "weather.partlycloudy": "Puolipilvistä",
    "weather.pouring": "Rankkasadetta",
    "weather.rainy": "Sadetta",
    "weather.snowy": "Lunta",
    "weather.snowy-rainy": "Räntää",
    "weather.sunny": "Aurinkoista",
    "weather.windy": "Tuulista",
    "weather.windy-variant": "Tuulista ja pilvistä",

    "date.weekdays": "sunnuntai,maanantai,tiistai,keskiviikko,torstai,perjantai,lauantai",
    "date.months": "tammi,helmi,maalis,huhti,touko,kesä,heinä,elo,syys,loka,marras,joulu",
    "date.format": "{weekday} {day}.{monthNum}.{year}",
    "number.decimal": ",",
    "date.short": "{day}.{monthNum}.",
    "date.weekdaysShort": "su,ma,ti,ke,to,pe,la",
    "forecast.today": "Tänään",
    "forecast.night": "Yö",
    "forecast.none": "Ennustetta ei saatavilla",
    "date.today": "Tänään {0}",
    "date.yesterday": "Eilen {0}",

    "bs.open": "Auki",
    "bs.closed": "Kiinni",
    "bs.detected": "Havaittu",
    "bs.clear": "Ei havaintoa",
    "bs.wet": "Märkä",
    "bs.dry": "Kuiva",
    "bs.problem": "Ongelma",
    "bs.ok": "OK",
    "bs.unsafe": "Vaarallinen",
    "bs.safe": "Turvallinen",
    "bs.low": "Matala",
    "bs.normal": "Normaali",
    "bs.connected": "Yhdistetty",
    "bs.disconnected": "Ei yhteyttä",
    "bs.running": "Käynnissä",
    "bs.notRunning": "Pysähtynyt",
};

var STRINGS: Record<LanguageCode, Partial<Record<MessageKey, string>>> = { en: EN, fi: FI };
var lang: LanguageCode = "en";

export function setLanguage(code: string) {
  lang = code === "fi" ? "fi" : "en";
  document.documentElement.lang = lang;
}

/** For keys built at runtime ("state." + state): narrows a string to a known key. */
export function hasKey(key: string): key is MessageKey {
  return Object.prototype.hasOwnProperty.call(EN, key);
}

export function t(key: MessageKey, ...args: (string | number)[]): string {
  var s = STRINGS[lang][key];
  if (s == null) s = EN[key];
  for (var i = 0; i < args.length; i++) s = s.split("{" + i + "}").join(String(args[i]));
  return s;
}

/** A key from markup (data-i18n): translated if known, else shown as is. */
function tAny(key: string): string {
  return hasKey(key) ? t(key) : key;
}

// Translate static markup: data-i18n → textContent, data-i18n-html → innerHTML,
// data-i18n-placeholder → placeholder, data-i18n-title → title.
export function translateDocument(root?: ParentNode) {
  var nodes = (root || document).querySelectorAll<HTMLElement>("[data-i18n], [data-i18n-html], [data-i18n-placeholder], [data-i18n-title]");
  for (var i = 0; i < nodes.length; i++) {
    var n = nodes[i];
    var text = n.getAttribute("data-i18n");
    var html = n.getAttribute("data-i18n-html");
    var placeholder = n.getAttribute("data-i18n-placeholder");
    var title = n.getAttribute("data-i18n-title");
    if (text) n.textContent = tAny(text);
    if (html) n.innerHTML = tAny(html);
    if (placeholder) n.setAttribute("placeholder", tAny(placeholder));
    if (title) n.title = tAny(title);
  }
}
