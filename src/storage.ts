// Per-device settings in localStorage. Every call is guarded: localStorage can throw (old Safari
// in private mode), and then settings simply are not remembered.

export var LS_URL = "ha_url";
export var LS_TOKEN = "ha_token";
export var LS_THEME = "ha_theme";

export var storage = {
  get(key: string): string | null {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  },
  set(key: string, value: string) {
    try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
  },
  remove(key: string) {
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
  },
};
