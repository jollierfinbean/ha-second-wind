// Opens the WebSocket to Home Assistant. The demo build (HA_DEMO=1) replaces this module with
// src/demo/socket.ts, which simulates Home Assistant in the page (see build/vite-plugin-dashboard.ts).
export function openSocket(url: string): WebSocket {
  return new WebSocket(url);
}
