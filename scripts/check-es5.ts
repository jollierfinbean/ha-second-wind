// Fails if the old-browser output in dist/ contains syntax newer than ES5.
// Checks the *-legacy-*.js chunks and the inline nomodule scripts in index.html.
// Usage: node scripts/check-es5.ts [outDir]  (Node 22.18+ runs TypeScript directly)
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "acorn";

const outDir = process.argv[2] || "dist";
const sources: [name: string, code: string][] = [];

for (const name of readdirSync(join(outDir, "assets"))) {
  if (/-legacy-.*\.js$/.test(name)) sources.push([join("assets", name), readFileSync(join(outDir, "assets", name), "utf8")]);
}
const html = readFileSync(join(outDir, "index.html"), "utf8");
const inline = /<script\b(?=[^>]*\bnomodule\b)[^>]*>([\s\S]*?)<\/script>/g;
let m: RegExpExecArray | null;
let i = 0;
while ((m = inline.exec(html))) {
  const code = m[1] || "";
  if (code.trim()) sources.push(["index.html inline script " + ++i, code]);
}

if (!sources.some(([name]) => name.startsWith("assets/"))) {
  console.error("No legacy chunks found in " + outDir + "/assets. Is @vitejs/plugin-legacy still enabled?");
  process.exit(1);
}

let failed = 0;
for (const [name, code] of sources) {
  try {
    parse(code, { ecmaVersion: 5, sourceType: "script" });
    console.log("ES5 OK   " + name);
  } catch (e) {
    failed++;
    const err = e as SyntaxError & { pos?: number };
    const pos = err.pos || 0;
    console.error("NOT ES5  " + name + ": " + err.message + "\n         …" + code.slice(Math.max(0, pos - 60), pos + 60) + "…");
  }
}
process.exit(failed ? 1 : 0);
