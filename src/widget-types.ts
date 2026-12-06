// Widget type metadata. Pure data with no DOM access, so the build-time dashboard compiler
// (build/vite-plugin-dashboard.ts) can import it as well as the browser code.

// Types that need an `entity` field.
export const ENTITY_TYPES = [
  "entity", "toggle", "light", "button", "cover", "lock", "climate", "media", "sensor", "weather", "sun", "forecast",
] as const;

// "stack" groups widgets in a row or column; "card" holds free-form HTML with {{ entity }} bindings.
export const WIDGET_TYPES = [...ENTITY_TYPES, "entities", "heading", "clock", "action", "stack", "card", "link"] as const;

export type EntityWidgetType = (typeof ENTITY_TYPES)[number];
export type WidgetType = (typeof WIDGET_TYPES)[number];

export function isWidgetType(type: string): type is WidgetType {
  return (WIDGET_TYPES as readonly string[]).indexOf(type) !== -1;
}

export function isEntityType(type: string): type is EntityWidgetType {
  return (ENTITY_TYPES as readonly string[]).indexOf(type) !== -1;
}

// Widget type picked for an entity when no specific one is given (e.g. in the auto view).
export var DOMAIN_WIDGET: Record<string, EntityWidgetType | undefined> = {
  light: "light",
  switch: "toggle", fan: "toggle", input_boolean: "toggle", automation: "toggle", siren: "toggle", humidifier: "toggle",
  script: "button", scene: "button", button: "button", input_button: "button",
  cover: "cover", lock: "lock", climate: "climate", media_player: "media", weather: "weather",
  sensor: "sensor", binary_sensor: "sensor", input_number: "sensor", counter: "sensor",
  sun: "sun",
};

export function widgetTypeFor(entityId: string): EntityWidgetType {
  return DOMAIN_WIDGET[entityId.split(".")[0] || ""] || "entity";
}
