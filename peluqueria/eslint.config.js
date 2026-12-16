// Configuración del linter (ESLint). Solo se usa en desarrollo.
"use strict";
const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  { ignores: ["original/**", "node_modules/**"] },
  js.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: Object.assign({}, globals.browser, globals.node),
    },
    rules: {
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
      "no-control-regex": "off",
      eqeqeq: ["error", "smart"],
      "no-implicit-globals": "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-restricted-properties": [
        "error",
        { property: "innerHTML", message: "Usa textContent o el() para evitar XSS." },
        { property: "outerHTML", message: "Usa textContent o el() para evitar XSS." },
        { property: "insertAdjacentHTML", message: "Usa textContent o el() para evitar XSS." },
      ],
    },
  },
  {
    files: ["herramientas/**/*.js", "pruebas/**/*.js", "eslint.config.js"],
    languageOptions: { sourceType: "commonjs", globals: Object.assign({}, globals.node) },
  },
  {
    files: ["sitio/app/sw.js"],
    languageOptions: { globals: Object.assign({}, globals.serviceworker) },
  },
];
