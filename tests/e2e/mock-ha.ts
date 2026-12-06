// A fake Home Assistant for the browser tests: just enough of the WebSocket API (auth, states,
// state_changed events, services, forecasts, ping) to drive the dashboard. Each test starts its
// own on a free port, so tests do not share state.
import http from "node:http";
import crypto from "node:crypto";
import type { Duplex } from "node:stream";
import type { AddressInfo } from "node:net";
import type { ForecastItem, HassEntity } from "../../src/types.ts";

export const GOOD_TOKEN = "good-token";

export interface ServiceCall {
  domain: string;
  service: string;
  entityId: string | null;
  data: Record<string, unknown>;
}

export interface MockHa {
  /** http://127.0.0.1:<port>, for the page's URL setting. */
  url: string;
  /** Every call_service received, oldest first. */
  calls: ServiceCall[];
  /** Number of WebSocket connections so far. */
  connections(): number;
  /** Changes an entity and sends state_changed to every connected page. */
  setState(entityId: string, state: string, attributes?: HassEntity["attributes"]): void;
  /** Closes every open connection, as when Home Assistant restarts. */
  dropConnections(): void;
  close(): Promise<void>;
}

interface Incoming {
  id?: number;
  type: string;
  access_token?: string;
  domain?: string;
  service?: string;
  service_data?: Record<string, unknown>;
  target?: { entity_id?: string };
  forecast_type?: string;
}

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

/** One unfragmented text frame (server frames are not masked). */
function textFrame(text: string): Buffer {
  const payload = Buffer.from(text);
  const n = payload.length;
  let head: Buffer;
  if (n < 126) head = Buffer.from([0x81, n]);
  else if (n < 65536) head = Buffer.from([0x81, 126, n >> 8, n & 255]);
  else {
    head = Buffer.alloc(10);
    head[0] = 0x81;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(n), 2);
  }
  return Buffer.concat([head, payload]);
}

/** Splits complete client frames off the buffer: [opcode, payload][] and the rest. */
function readFrames(buf: Buffer): { frames: [number, Buffer][]; rest: Buffer } {
  const frames: [number, Buffer][] = [];
  while (buf.length >= 2) {
    const opcode = (buf[0] ?? 0) & 15;
    let len = (buf[1] ?? 0) & 127;
    let off = 2;
    if (len === 126) {
      if (buf.length < 4) break;
      len = buf.readUInt16BE(2);
      off = 4;
    } else if (len === 127) {
      if (buf.length < 10) break;
      len = Number(buf.readBigUInt64BE(2));
      off = 10;
    }
    if (buf.length < off + 4 + len) break;
    const mask = buf.subarray(off, off + 4);
    const data = Buffer.from(buf.subarray(off + 4, off + 4 + len));
    for (let i = 0; i < len; i++) data[i] = (data[i] ?? 0) ^ (mask[i % 4] ?? 0);
    frames.push([opcode, data]);
    buf = buf.subarray(off + 4 + len);
  }
  return { frames, rest: buf };
}

function forecast(type: string): ForecastItem[] {
  const step = type === "hourly" ? 3600e3 : 86400e3;
  const start = Date.UTC(2026, 11, 6, 12);
  return ["sunny", "rainy", "cloudy", "snowy", "sunny", "rainy", "cloudy", "snowy"].map((condition, i) => ({
    datetime: new Date(start + i * step).toISOString(),
    condition,
    temperature: 2 + i,
    templow: -1 - i,
    precipitation: i % 3 ? 0.5 * i : 0,
  }));
}

/** What a service call does to an entity's state, for the services the dashboard uses. */
function applyService(old: HassEntity, service: string, data: Record<string, unknown>): HassEntity | null {
  const on = (attrs: HassEntity["attributes"] = {}) => ({ ...old, state: "on", attributes: { ...old.attributes, ...attrs } });
  const off = () => ({ ...old, state: "off" });
  switch (service) {
    case "toggle": return old.state === "on" ? off() : on();
    case "turn_on": {
      const pct = data.brightness_pct;
      return on(typeof pct === "number" ? { brightness: Math.round(pct * 2.55) } : {});
    }
    case "turn_off": return off();
    case "lock": return { ...old, state: "locked" };
    case "unlock": return { ...old, state: "unlocked" };
    case "open_cover": return { ...old, state: "open", attributes: { ...old.attributes, current_position: 100 } };
    case "close_cover": return { ...old, state: "closed", attributes: { ...old.attributes, current_position: 0 } };
    default: return null;
  }
}

export async function startMockHa(initial: HassEntity[]): Promise<MockHa> {
  const states = new Map(initial.map((s) => [s.entity_id, s]));
  const calls: ServiceCall[] = [];
  const clients = new Set<{ sock: Duplex; send: (msg: object) => void; stateSub: number | null }>();
  const sockets = new Set<Duplex>(); // upgraded sockets, which server.close() does not track
  let connections = 0;

  function changed(entityId: string, newState: HassEntity) {
    const oldState = states.get(entityId) ?? null;
    states.set(entityId, newState);
    for (const c of clients) {
      if (c.stateSub == null) continue;
      c.send({
        id: c.stateSub,
        type: "event",
        event: { event_type: "state_changed", data: { entity_id: entityId, old_state: oldState, new_state: newState } },
      });
    }
  }

  const server = http.createServer((_req, res) => {
    res.writeHead(404);
    res.end();
  });

  server.on("upgrade", (req: http.IncomingMessage, sock: Duplex) => {
    if (req.url !== "/api/websocket") {
      sock.end("HTTP/1.1 404 Not Found\r\n\r\n");
      return;
    }
    const accept = crypto.createHash("sha1").update(String(req.headers["sec-websocket-key"]) + WS_GUID).digest("base64");
    sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
    connections++;
    sockets.add(sock);
    const client = { sock, send: (msg: object) => sock.write(textFrame(JSON.stringify(msg))), stateSub: null as number | null };
    let authed = false;
    let buf: Buffer = Buffer.alloc(0);
    client.send({ type: "auth_required", ha_version: "2026.12.0" });

    sock.on("data", (chunk: Buffer) => {
      const { frames, rest } = readFrames(Buffer.concat([buf, chunk]));
      buf = rest;
      for (const [opcode, data] of frames) {
        if (opcode === 8) {
          sock.end();
          return;
        }
        if (opcode !== 1) continue;
        handle(JSON.parse(data.toString()) as Incoming);
      }
    });
    sock.on("close", () => {
      clients.delete(client);
      sockets.delete(sock);
    });
    sock.on("error", () => clients.delete(client));

    function handle(m: Incoming) {
      const send = client.send;
      const ok = (result: unknown = null) => send({ id: m.id, type: "result", success: true, result });
      if (!authed) {
        if (m.type === "auth" && m.access_token === GOOD_TOKEN) {
          authed = true;
          clients.add(client);
          send({ type: "auth_ok", ha_version: "2026.12.0" });
        } else {
          send({ type: "auth_invalid", message: "Invalid access token or password" });
          sock.end();
        }
        return;
      }
      switch (m.type) {
        case "subscribe_events":
          client.stateSub = m.id ?? null;
          return ok();
        case "get_states":
          return ok([...states.values()]);
        case "ping":
          return send({ id: m.id, type: "pong" });
        case "unsubscribe_events":
          return ok();
        case "weather/subscribe_forecast": {
          ok();
          const type = m.forecast_type ?? "daily";
          return send({ id: m.id, type: "event", event: { type, forecast: forecast(type) } });
        }
        case "call_service": {
          const call: ServiceCall = {
            domain: m.domain ?? "",
            service: m.service ?? "",
            entityId: m.target?.entity_id ?? null,
            data: m.service_data ?? {},
          };
          calls.push(call);
          ok({ context: { id: "ctx" } });
          const old = call.entityId ? states.get(call.entityId) : undefined;
          const next = old && applyService(old, call.service, call.data);
          if (call.entityId && next) changed(call.entityId, next);
          return;
        }
        default:
          return send({ id: m.id, type: "result", success: false, error: { code: "unknown_command", message: "Unknown command." } });
      }
    }
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;

  return {
    url: "http://127.0.0.1:" + port,
    calls,
    connections: () => connections,
    setState(entityId, state, attributes) {
      const old = states.get(entityId);
      changed(entityId, { entity_id: entityId, state, attributes: attributes ?? old?.attributes ?? {} });
    },
    dropConnections() {
      for (const c of clients) c.sock.destroy();
      clients.clear();
    },
    close() {
      for (const sock of sockets) sock.destroy();
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
