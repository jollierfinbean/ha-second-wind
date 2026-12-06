// Fails if the built JavaScript or CSS grows past its budget. The iPad 2 parses JavaScript
// slowly, so the old-browser bundle (what it loads) has the tightest budget. Sizes are the raw
// bytes the browser parses; gzip is shown for reference. The dashboard's config and icons are
// part of the main chunk, so the budgets are for the example dashboard.html that CI builds.
// Usage: node scripts/check-size.ts [outDir]
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const outDir = process.argv[2] || "dist";

/** [name, which files, budget in KB]. Raise a budget on purpose, in its own commit. */
const BUDGETS: [string, RegExp, number][] = [
  ["old-browser JS (iOS 9, Android 4.4)", /-legacy-.*\.js$/, 240],
  ["modern JS", /^(?!.*-legacy-).*\.js$/, 160],
  ["CSS", /\.css$/, 20],
];

const files = readdirSync(join(outDir, "assets"));
const kb = (n: number) => (n / 1024).toFixed(1) + " KB";
let failed = false;

for (const [name, pattern, budget] of BUDGETS) {
  const matched = files.filter((f) => pattern.test(f));
  if (!matched.length) {
    console.error("FAIL  " + name + ": no files in " + outDir + "/assets match " + pattern);
    failed = true;
    continue;
  }
  let raw = 0;
  let gzip = 0;
  for (const f of matched) {
    const data = readFileSync(join(outDir, "assets", f));
    raw += data.length;
    gzip += gzipSync(data, { level: 9 }).length;
  }
  const over = raw > budget * 1024;
  if (over) failed = true;
  console.log((over ? "FAIL  " : "OK    ") + name + ": " + kb(raw) + " of " + budget + " KB (" + kb(gzip) + " gzipped)");
}

if (failed) {
  console.error("\nOver budget. Find what grew, or raise the budget in scripts/check-size.ts on purpose.");
  process.exit(1);
}
