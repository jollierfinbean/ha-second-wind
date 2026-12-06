import { defineConfig, type Plugin } from "vite";
import legacy from "@vitejs/plugin-legacy";
import { transformAsync } from "@babel/core";
import dashboard from "./build/vite-plugin-dashboard.ts";

// Keep in sync with "browserslist" in package.json (read by autoprefixer, eslint-plugin-compat, stylelint).
const targets = ["iOS >= 9", "Safari >= 9", "Android >= 4.4", "Chrome >= 49", "Firefox >= 52", "Edge >= 15", "> 0.5%"];

/**
 * Vite 8 + plugin-legacy 8 builds the legacy polyfill chunk only down to ES2015
 * (Rolldown's module wrappers use arrow functions). iOS 9 and Android 4.4 cannot parse
 * that, so every legacy chunk is run through Babel once more to get ES5.
 */
function legacyToES5(): Plugin {
  return {
    name: "legacy-to-es5",
    apply: "build",
    enforce: "post",
    async generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== "chunk" || !/-legacy[-.]/.test(file.fileName)) continue;
        const res = await transformAsync(file.code, {
          babelrc: false,
          configFile: false,
          sourceType: "script",
          compact: true,
          comments: false,
          presets: [["@babel/preset-env", { targets, modules: false, useBuiltIns: false }]],
        });
        if (!res || res.code == null) throw new Error("legacy-to-es5: Babel returned no code for " + file.fileName);
        file.code = res.code;
      }
    },
  };
}

export default defineConfig({
  // Relative paths: dist/ also works from a subdirectory (e.g. HA's /local/dashboard/).
  base: "./",
  plugins: [
    dashboard(),
    legacy({
      targets,
      // Polyfills for the modern build too (gaps in iOS 13–15 Safari).
      modernPolyfills: true,
    }),
    legacyToES5(),
  ],
  build: {
    // Vite 8's default minifier (Oxc) turns strings into `template literals`, even in
    // the legacy chunk → Android 4.4 fails. Terser with ES5 output does not.
    minify: "terser",
    terserOptions: { ecma: 5, format: { ecma: 5 }, safari10: true },
    // Keep CSS minification from emitting syntax old browsers do not know (e.g. #rrggbbaa).
    cssTarget: ["ios9", "safari9", "chrome49", "firefox52", "edge15"],
  },
});
