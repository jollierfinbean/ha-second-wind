// Stands in for src/socket.ts in the demo build (HA_DEMO=1): instead of a WebSocket, an object
// that speaks enough of Home Assistant's WebSocket API to the client in src/ha.ts, backed by the
// simulated home in src/demo/home.ts. Any URL and token connect.
import { allStates, callService, forecast, onStateChanged } from "./home.ts";

interface Command {
  id?: number;
  type: string;
  domain?: string;
  service?: string;
  service_data?: Record<string, unknown>;
  target?: { entity_id?: string };
  forecast_type?: string;
}

/** Delay before each reply, like a fast local network. */
var LATENCY = 30;

class DemoSocket {
  readyState = 0;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  private authed = false;
  private stopEvents: (() => void) | null = null;

  constructor() {
    setTimeout(() => {
      if (this.readyState !== 0) return;
      this.readyState = 1;
      if (this.onopen) this.onopen({});
      this.reply({ type: "auth_required", ha_version: "demo" });
    }, LATENCY);
  }

  send(text: string) {
    if (this.readyState !== 1) return;
    var cmd = JSON.parse(text) as Command;
    // The client's own messages: the shapes are known.
    this.handle(cmd);
  }

  close() {
    if (this.readyState > 1) return;
    this.readyState = 3;
    if (this.stopEvents) this.stopEvents();
    setTimeout(() => { if (this.onclose) this.onclose({}); }, 0);
  }

  private reply(msg: object) {
    setTimeout(() => {
      if (this.readyState === 1 && this.onmessage) this.onmessage({ data: JSON.stringify(msg) });
    }, LATENCY);
  }

  private result(id: number | undefined, result: unknown) {
    this.reply({ id: id, type: "result", success: true, result: result });
  }

  private handle(m: Command) {
    if (!this.authed) {
      if (m.type !== "auth") return;
      this.authed = true;
      this.reply({ type: "auth_ok", ha_version: "demo" });
      return;
    }
    switch (m.type) {
      case "subscribe_events": {
        var id = m.id;
        if (this.stopEvents) this.stopEvents();
        this.stopEvents = onStateChanged((entityId, oldState, newState) => {
          this.reply({
            id: id,
            type: "event",
            event: { event_type: "state_changed", data: { entity_id: entityId, old_state: oldState, new_state: newState } },
          });
        });
        this.result(id, null);
        return;
      }
      case "get_states":
        this.result(m.id, allStates());
        return;
      case "ping":
        this.reply({ id: m.id, type: "pong" });
        return;
      case "weather/subscribe_forecast": {
        var type = m.forecast_type || "daily";
        this.result(m.id, null);
        this.reply({ id: m.id, type: "event", event: { type: type, forecast: forecast(type) } });
        return;
      }
      case "call_service":
        this.result(m.id, { context: { id: "demo" } });
        callService(m.domain || "", m.service || "", (m.target && m.target.entity_id) || null, m.service_data || {});
        return;
      default:
        // unsubscribe_events and anything else: accepted, no effect.
        this.result(m.id, null);
    }
  }
}

export function openSocket(): WebSocket {
  // Only the parts of WebSocket that src/ha.ts uses.
  return new DemoSocket() as unknown as WebSocket;
}
