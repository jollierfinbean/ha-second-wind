// Shapes shared by the build (dashboard compiler, config normalization) and the browser code.
// No DOM types here: the build-time code imports this file too.
import type { EntityWidgetType, WidgetType } from "./widget-types.ts";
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

/** Output of build/dashboard-html.ts: tag attributes, typed but not yet validated. */
export interface RawNode {
  __line?: number;
  [key: string]: unknown;
}

export type Language = "en" | "fi";
/** <dashboard time-format>: 24-hour clock, or 12-hour with AM/PM. */
export type TimeFormat = "24h" | "12h";
export type ForecastType = "auto" | "daily" | "hourly" | "twice_daily";

/** <item> in <entities>. */
export interface EntityItem {
  entity: string;
  name?: string;
  icon?: string;
}

/**
 * One test in an if="…" condition, against an entity's state or one of its attributes.
 * ==/!= compare text and match any of the values ("in" and "not in" give several);
 * the others compare numbers. A missing entity or attribute makes the test false.
 */
export type Comparison =
  | { entity: string; attribute: string | null; op: "==" | "!="; values: string[] }
  | { entity: string; attribute: string | null; op: "<" | ">" | "<=" | ">="; value: number };

/** if="…", compiled by build/condition.ts: true when all tests of any group are ("or" of "and"s). */
export type Condition = Comparison[][];

/** Fields of every widget, including <heading>, <row> and <column>. */
export interface VisibilityOptions {
  /** Shown only while this holds (src/condition.ts). */
  if?: Condition;
}

/** Fields every card has. */
export interface CommonOptions extends VisibilityOptions {
  name?: string;
  icon?: string;
  /** false hides the header row (icon, name, state); the content gets the whole card. */
  header?: boolean;
  /** Grid columns and rows. Always set by normalize(); widgets made at runtime leave them out. */
  width?: number;
  height?: number;
}

/** A card bound to one entity. */
export interface EntityOptions extends CommonOptions {
  entity: string;
}

interface ServiceOptions {
  /** "domain.service"; without it, a button presses or toggles its entity. */
  service?: string;
  label?: string;
  data?: ServiceData;
}

interface ForecastOptions {
  forecast?: ForecastType;
  count?: number;
}

/**
 * The options of each widget type (the tag name). build/dashboard-html.ts only allows attributes that
 * exist here (checked at compile time), and build/normalize.ts validates their values.
 */
export interface WidgetOptions {
  entity: EntityOptions;
  toggle: EntityOptions;
  light: EntityOptions & { slider?: boolean };
  button: EntityOptions & ServiceOptions;
  cover: EntityOptions;
  lock: EntityOptions;
  climate: EntityOptions & { step?: number };
  media: EntityOptions;
  sensor: EntityOptions & { digits?: number };
  weather: EntityOptions & ForecastOptions;
  forecast: EntityOptions & ForecastOptions;
  sun: EntityOptions;
  entities: CommonOptions & { title?: string; entities: EntityItem[] };
  heading: VisibilityOptions & { text?: string; width?: number; height?: number };
  clock: CommonOptions & { seconds?: boolean; date?: boolean };
  action: CommonOptions & ServiceOptions & { service: string; entity?: string };
  /** <row> and <column>. */
  stack: VisibilityOptions & { direction: "row" | "column"; widgets: WidgetConfig[]; width: number; height: number };
  /** html has {{ }} bindings compiled to <span data-bind>; bindings lists their entities. */
  card: CommonOptions & { html: string; bindings: string[]; digits?: number };
  /** Exactly one of to (a view path) and href. */
  link: CommonOptions & { to?: string; href?: string; entity?: string };
}

/** A validated widget of one of the types K (build/normalize.ts). */
export type WidgetConfigOf<K extends WidgetType> = { [T in K]: WidgetOptions[T] & { type: T } }[K];
export type WidgetConfig = WidgetConfigOf<WidgetType>;

// Compile-time checks: every widget type has options, and the types widget-types.ts says need
// an entity are exactly the ones whose options require one.
type TypesWithEntity = { [T in WidgetType]: WidgetOptions[T] extends { entity: string } ? T : never }[WidgetType];
type Assert<T extends true> = T;
export type CheckEntityTypes = Assert<[EntityWidgetType] extends [TypesWithEntity] ? ([TypesWithEntity] extends [EntityWidgetType] ? true : false) : false>;
export type CheckWidgetOptions = Assert<[Exclude<keyof WidgetOptions, WidgetType>] extends [never] ? true : false>;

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

/** At least one view (the build makes sure). */
export type Views = [ViewConfig, ...ViewConfig[]];

export interface DashboardConfig {
  title: string;
  language: Language;
  timeFormat: TimeFormat;
  /** A theme name or a mode ("auto", "sun"). */
  theme: string;
  lightTheme: string;
  darkTheme: string;
  themes: Record<string, CustomTheme>;
  server: string | null;
  columns: number | null;
  views: Views;
}

/** The "virtual:dashboard" module (build/vite-plugin-dashboard.ts). */
export interface DashboardBundle {
  config: DashboardConfig;
  server: string | null;
  token: string | null;
  /** MDI icon name → SVG path data. */
  icons: Record<string, string>;
}
