// Widget type metadata. Pure data with no DOM access, so the build-time dashboard compiler
// (vite-plugin-dashboard.js) can import it as well as the browser code.

// Widget type picked for an entity when no specific one is given (e.g. in the auto view).
export var DOMAIN_WIDGET = {
  light: "light",
  switch: "toggle", fan: "toggle", input_boolean: "toggle", automation: "toggle", siren: "toggle", humidifier: "toggle",
  script: "button", scene: "button", button: "button", input_button: "button",
  cover: "cover", lock: "lock", climate: "climate", media_player: "media", weather: "weather",
  sensor: "sensor", binary_sensor: "sensor", input_number: "sensor", counter: "sensor",
  sun: "sun",
};

// Types that need an `entity` field.
export var ENTITY_TYPES = ["entity", "toggle", "light", "button", "cover", "lock", "climate", "media", "sensor", "weather", "sun", "forecast"];

// "stack" groups widgets in a row or column; "card" holds free-form HTML with {{ entity }} bindings.
export var WIDGET_TYPES = ENTITY_TYPES.concat(["entities", "heading", "clock", "action", "stack", "card", "link"]);

export function widgetTypeFor(entityId) {
  return DOMAIN_WIDGET[entityId.split(".")[0]] || "entity";
}
