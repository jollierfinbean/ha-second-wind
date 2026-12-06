// Shapes shared by the build (dashboard compiler, config normalization) and the browser code.
// No DOM types here: the build-time code imports this file too.
import type { WidgetType } from "./widget-types.ts";
import type { BuiltinThemeName, ThemeVars } from "./themes.ts";

// ---------- Home Assistant ----------

/** One item of a weather forecast (weather/subscribe_forecast or the old "forecast" attribute). */
export interface ForecastItem {
  datetime: string;
  condition?: string;
  temperature?: number | null;
  templow?: number | null;
  precipitation?: number | null;
  precipitation_probability?: number | null;
  is_daytime?: boolean;
}

/** Entity attributes. The ones the dashboard reads are listed; integrations add any others. */
export interface HassAttributes {
  friendly_name?: string;
  icon?: string;
  unit_of_measurement?: string;
  device_class?: string;
  supported_features?: number;
  // light
  brightness?: number | null;
  supported_color_modes?: string[];
  // climate, weather
  temperature?: number | null;
  current_temperature?: number | null;
  temperature_unit?: string;
  humidity?: number | null;
  wind_speed?: number | null;
  wind_speed_unit?: string;
  precipitation_unit?: string;
  forecast?: ForecastItem[];
  // cover, media player
  current_position?: number | null;
  media_title?: string | null;
  // sun
  next_setting?: string;
  next_rising?: string;
  [key: string]: unknown;
}

/** A state object from get_states or a state_changed event. */
export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: HassAttributes;
  last_changed?: string;
  last_updated?: string;
}

/** Service data for call_service. */
export type ServiceData = Record<string, unknown>;

// ---------- Dashboard config ----------

/** Output of dashboard-html.ts: tag attributes, typed but not yet validated. */
export interface RawNode {
  __line?: number;
  [key: string]: unknown;
}

export type Language = "en" | "fi";
export type ForecastType = "auto" | "daily" | "hourly" | "twice_daily";

/** <item> in <entities>. */
export interface EntityItem {
  entity: string;
  name?: string;
  icon?: string;
  service?: string;
  data?: ServiceData;
}

/**
 * A validated widget (src/config.ts). One shape for every type: which fields a tag may have
 * is enforced by ALLOWED_ATTRS in dashboard-html.ts.
 */
export interface WidgetConfig {
  type: WidgetType;
  entity?: string;
  name?: string;
  icon?: string;
  /** Grid columns and rows. Always set by normalize(); widgets made at runtime leave them out. */
  width?: number;
  height?: number;
  // <light>
  slider?: boolean;
  // <sensor>, <card>
  digits?: number;
  // <climate>
  step?: number;
  // <button>, <action>
  service?: string;
  label?: string;
  data?: ServiceData;
  // <weather>, <forecast>
  forecast?: ForecastType;
  count?: number;
  // <link>
  to?: string;
  href?: string;
  // <entities>, <heading>
  title?: string;
  text?: string;
  entities?: EntityItem[];
  // <clock>
  seconds?: boolean;
  date?: boolean;
  // <row>, <column>
  direction?: "row" | "column";
  widgets?: WidgetConfig[];
  // <card>
  html?: string;
  bindings?: string[];
}

export interface ViewConfig {
  title: string;
  icon: string;
  path: string;
  type: "widgets" | "auto";
  columns: number | null;
  /** type="auto": only these domains. */
  domains: string[] | null;
  /** No tab; opened from a <link>, shows a back button. */
  subview: boolean;
  /** Fixed back button target (a view path). */
  back: string | null;
  /** Paths of the views that link here. */
  backlinks: string[];
  widgets: WidgetConfig[];
}

export interface CustomTheme {
  base: BuiltinThemeName;
  vars: ThemeVars;
}

export interface DashboardConfig {
  title: string;
  language: Language;
  /** A theme name or a mode ("auto", "sun"). */
  theme: string;
  lightTheme: string;
  darkTheme: string;
  themes: Record<string, CustomTheme>;
  server: string | null;
  columns: number | null;
  views: ViewConfig[];
}

/** The "virtual:dashboard" module (vite-plugin-dashboard.ts). */
export interface DashboardBundle {
  config: DashboardConfig;
  server: string | null;
  token: string | null;
  /** MDI icon name → SVG path data. */
  icons: Record<string, string>;
}
