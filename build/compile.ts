// Source text of a dashboard file → validated config. Used by the Vite plugin and the tests.
import { compileDashboardHtml } from "./dashboard-html.ts";
import { normalize } from "./normalize.ts";
import type { DashboardConfig } from "../src/types.ts";

export interface CompiledDashboard {
  config: DashboardConfig;
  /** Icons the dashboard names, to bundle. */
  icons: string[];
}

/**
 * Parses and validates a dashboard. Errors are thrown as "file:line: message" (or
 * "file → message" when there is no line), ready to show to the dashboard author.
 */
export function compileDashboard(
  source: string,
  fileName: string,
  options: { iconExists: (name: string) => boolean },
): CompiledDashboard {
  const { raw, icons } = compileDashboardHtml(source, fileName, options);
  try {
    return { config: normalize(raw), icons };
  } catch (e) {
    // Widget errors carry "line N: …"; show them like the parser's own "file:N: …".
    const message = (e as Error).message;
    const m = /^line (\d+): ([\s\S]*)$/.exec(message);
    throw new Error(m ? fileName + ":" + m[1] + ": " + m[2] : fileName + " → " + message, { cause: e });
  }
}
