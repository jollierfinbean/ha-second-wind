// What happens when the dashboard file is missing: a typo in HA_DASHBOARD must fail the build.
import { describe, expect, it } from "vitest";
import { missingDashboardError } from "../../build/dashboard-file.ts";

describe("missingDashboardError", () => {
  it("fails a build of a file that HA_DASHBOARD names", () => {
    expect(missingDashboardError("sylvj.html", true, true)).toBe(
      "sylvj.html not found (HA_DASHBOARD names it). Create it, or point HA_DASHBOARD at an existing dashboard file.",
    );
  });

  it("fails the dev server too when HA_DASHBOARD names the file", () => {
    expect(missingDashboardError("sylvj.html", true, false)).toContain("sylvj.html not found");
  });

  it("fails a build of the default file when it is missing", () => {
    expect(missingDashboardError("dashboard.html", false, true)).toBe(
      "dashboard.html not found. Create it, or point HA_DASHBOARD at an existing dashboard file.",
    );
  });

  it("lets only the dev server fall back to the default view", () => {
    expect(missingDashboardError("dashboard.html", false, false)).toBeNull();
  });
});
