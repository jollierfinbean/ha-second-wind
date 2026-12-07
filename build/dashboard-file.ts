// What to do when the dashboard file does not exist (used by vite-plugin-dashboard.ts).
//
// A build must never turn a typo in HA_DASHBOARD into a working page with the wrong content, so a
// missing file is an error when the file was named (HA_DASHBOARD) or when building. Only the dev
// server without HA_DASHBOARD falls back to the default "All" view.

/** The error message for a missing dashboard file, or null when the default view may be used. */
export function missingDashboardError(fileName: string, named: boolean, isBuild: boolean): string | null {
  if (!named && !isBuild) return null;
  return (
    fileName + " not found" +
    (named ? " (HA_DASHBOARD names it)" : "") +
    ". Create it, or point HA_DASHBOARD at an existing dashboard file."
  );
}
