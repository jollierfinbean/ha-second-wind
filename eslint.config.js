// Lint rules. The important part is the runtime code in src/, which has to run on iOS 9 Safari:
// eslint-plugin-compat checks global and static browser APIs against the browserslist in
// package.json, and the restricted-syntax rules catch DOM methods it cannot see (methods on
// elements and NodeLists). Syntax is handled by Babel and scripts/check-es5.ts.
import js from "@eslint/js";
import compat from "eslint-plugin-compat";
import globals from "globals";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

const seeDom = " See src/dom.ts.";

export default defineConfig(
  { ignores: ["dist/", "dist-*/", "node_modules/", "test-results/", "playwright-report/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  // Rules that use type information: floating promises, unsafe `any`, "[object Object]" strings.
  {
    files: ["**/*.ts"],
    extends: [tseslint.configs.recommendedTypeCheckedOnly],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
  },
  {
    rules: {
      // catch (e) {} is fine: ES5 needs the binding anyway.
      "@typescript-eslint/no-unused-vars": ["error", { caughtErrors: "none" }],
      // The runtime code uses var and function expressions on purpose (see CLAUDE.md); Babel
      // turns let/const into var for old browsers anyway.
      "no-var": "off",
      "prefer-const": "off",
    },
  },

  // Build-time code and config files run in Node.
  {
    files: ["*.js", "*.ts", "build/**/*.ts", "scripts/**/*.ts"],
    languageOptions: { globals: globals.node },
  },

  // Tests run in Node, and some of their code runs in the page.
  {
    files: ["tests/**/*.ts"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    // Playwright fixtures that use no other fixture still take `{}`.
    rules: { "no-empty-pattern": "off" },
  },

  // Runtime code runs in old browsers.
  {
    files: ["src/**/*.ts"],
    languageOptions: { globals: globals.browser },
    plugins: { compat },
    settings: {
      // core-js polyfills from @vitejs/plugin-legacy cover these in the old-browser bundle.
      polyfills: ["Promise", "Map", "Set", "Symbol", "Object.assign", "Array.from"],
    },
    rules: {
      "compat/compat": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name=/^(append|prepend|before|after|replaceWith)$/]",
          message: "append/prepend/before/after/replaceWith need iOS 10. Use appendChild / insertBefore / replaceChild." + seeDom,
        },
        {
          selector: "CallExpression[callee.property.name='remove'][arguments.length=0]",
          message: "Element.remove() needs iOS 10. Use parentNode.removeChild(el)." + seeDom,
        },
        {
          selector: "CallExpression[callee.property.name='closest']",
          message: "Element.closest() is missing on Android 4.4. Walk up parentNode instead." + seeDom,
        },
        {
          selector: "CallExpression[callee.property.name='forEach'][callee.object.type='CallExpression'][callee.object.callee.property.name=/^(querySelectorAll|getElementsBy)/]",
          message: "NodeList.forEach needs iOS 10. Use a for loop or Array.prototype.forEach.call(list, fn).",
        },
        {
          selector: "CallExpression[callee.property.name=/^(add|remove)EventListener$/] > ObjectExpression.arguments",
          message: "iOS 9 reads an options object as useCapture=true. Pass a boolean instead.",
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: "No fetch on iOS 9. Use XMLHttpRequest." },
        { name: "URL", message: "No URL constructor on iOS 9." },
        { name: "Intl", message: "Intl is missing or incomplete on old devices. Format by hand (src/format.ts)." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "CSS", property: "escape", message: "No CSS.escape on iOS 9." },
      ],
    },
  },
);
