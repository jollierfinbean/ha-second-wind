// Builds the GitHub Pages site into dist-site/: every example dashboard as a demo that runs
// against a Home Assistant simulated in the page (HA_DEMO=1, see src/demo/), and an index page
// with a live preview of each. The Pages workflow (.github/workflows/pages.yml) publishes it.
// Usage: node scripts/build-site.ts   (then e.g. npx vite preview --outDir dist-site)
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = "dist-site";

interface Example {
  /** Folder in the site. */
  slug: string;
  file: string;
  title: string;
  text: string;
}

const EXAMPLES: Example[] = [
  {
    slug: "home",
    file: "dashboard.html",
    title: "House",
    text: "Tabs, subviews for rooms with a back button, scenes, automatic views that list every light or every entity, and the TV on the home view while it plays.",
  },
  {
    slug: "kitchen",
    file: "examples/kitchen.html",
    title: "Kitchen tablet",
    text: "One view, no tab bar: an hourly forecast, a list card, a free-form card, a card that appears while the coffee maker is on, a custom theme and the 12-hour clock.",
  },
  {
    slug: "cottage",
    file: "examples/cottage.html",
    title: "Summer cottage (Finnish)",
    text: "The Finnish translation, a theme that turns light while the sun is up, a forecast card and a sauna subview.",
  },
];

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// In GitHub Actions, link each example to its source.
const repo = process.env.GITHUB_REPOSITORY;
const sourceUrl = (file: string) => (repo ? "https://github.com/" + repo + "/blob/" + (process.env.GITHUB_SHA || "main") + "/" + file : null);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const ex of EXAMPLES) {
  const outDir = join(OUT, ex.slug);
  console.log("\n" + ex.file + " → " + outDir);
  // HA_URL and HA_TOKEN are cleared so nothing from .env.local reaches the public site.
  const env = { ...process.env, HA_DEMO: "1", HA_DASHBOARD: ex.file, HA_URL: "", HA_TOKEN: "" };
  execFileSync("npx", ["vite", "build", "--outDir", outDir, "--logLevel", "warn"], { env, stdio: "inherit" });
  execFileSync("node", ["scripts/check-es5.ts", outDir], { stdio: "inherit" });
}

const cards = EXAMPLES.map((ex) => {
  const src = sourceUrl(ex.file);
  return `
  <article class="example">
    <a class="preview" href="${ex.slug}/" aria-label="Open ${escape(ex.title)}">
      <iframe src="${ex.slug}/" title="${escape(ex.title)}" loading="lazy" tabindex="-1"></iframe>
    </a>
    <h2><a href="${ex.slug}/">${escape(ex.title)}</a></h2>
    <p>${escape(ex.text)}</p>
    <p class="links"><a href="${ex.slug}/">Open</a>${src ? ` · <a href="${src}">Source (${escape(ex.file)})</a>` : ""}</p>
  </article>`;
}).join("\n");

const repoLink = repo ? `<a href="https://github.com/${repo}">github.com/${repo}</a>` : "";

writeFileSync(join(OUT, "index.html"), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Second Wind: example dashboards</title>
<style>
  body { margin: 0; padding: 32px 24px 48px; background: #0f141b; color: #e6e9ef; font: 16px/1.5 -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 1120px; margin: 0 auto; }
  h1 { margin: 0 0 8px; font-size: 32px; }
  .lead { margin: 0 0 32px; color: #a3acb9; max-width: 720px; }
  a { color: #7cb4ff; }
  .examples { display: flex; flex-wrap: wrap; margin: 0 -12px; }
  .example { width: 352px; margin: 0 12px 32px; }
  .preview { display: block; position: relative; width: 352px; height: 242px; overflow: hidden; border-radius: 12px; border: 1px solid #263040; background: #161d27; }
  /* A 1024 × 704 tablet screen, shown at a third of its size. */
  .preview iframe { width: 1056px; height: 726px; border: 0; transform: scale(.3333); transform-origin: 0 0; pointer-events: none; }
  h2 { margin: 16px 0 4px; font-size: 20px; }
  h2 a { color: inherit; text-decoration: none; }
  .example p { margin: 0 0 6px; color: #a3acb9; }
  .links { font-size: 14px; }
  footer { color: #6b7686; font-size: 14px; }
</style>
</head>
<body>
<main>
  <h1>Second Wind</h1>
  <p class="lead">A Home Assistant dashboard for old wall tablets (iOS 9+, Android 4.4+). These examples run
    against a simulated Home Assistant in your browser: tap lights, locks and scenes, and the
    states change as they would at home. Each one is a single <code>dashboard.html</code> file.</p>
  <div class="examples">
${cards}
  </div>
  <footer>${repoLink}</footer>
</main>
</body>
</html>
`);

console.log("\nSite in " + OUT + "/");
