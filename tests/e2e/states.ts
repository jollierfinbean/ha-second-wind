// Home Assistant states for tests/e2e/dashboard.html. light.ghost is missing on purpose.
import type { HassEntity } from "../../src/types.ts";

function entity(entity_id: string, state: string, attributes: HassEntity["attributes"] = {}): HassEntity {
  return { entity_id, state, attributes };
}

export const STATES: HassEntity[] = [
  entity("sun.sun", "above_horizon", { next_setting: "2026-12-06T13:30:00+00:00", next_rising: "2026-12-07T07:45:00+00:00" }),
  entity("light.kitchen", "off", { friendly_name: "Kitchen", supported_color_modes: ["brightness"] }),
  entity("light.porch", "on", { friendly_name: "Porch light", brightness: 255, supported_color_modes: ["brightness"] }),
  entity("switch.coffee", "off", { friendly_name: "Coffee maker" }),
  entity("sensor.outside", "-3.46", { friendly_name: "Outside temperature", unit_of_measurement: "°C", device_class: "temperature" }),
  entity("sensor.room_temperature", "21.5", { friendly_name: "Room temperature", unit_of_measurement: "°C" }),
  entity("lock.front", "locked", { friendly_name: "Front door" }),
  entity("binary_sensor.back_door", "off", { friendly_name: "Back door", device_class: "door" }),
  entity("weather.home", "rainy", {
    friendly_name: "Home", temperature: 3.4, humidity: 81, wind_speed: 12,
    temperature_unit: "°C", wind_speed_unit: "km/h", supported_features: 1,
  }),
  entity("scene.evening", "2026-12-01T18:00:00+00:00", { friendly_name: "Evening" }),
  entity("cover.blinds", "open", { friendly_name: "Blinds", current_position: 70 }),
];
