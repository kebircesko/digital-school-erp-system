import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/release/**",
      "apps/desktop/server-bundle/**",
      "output/**",
      "outputs/**",
      ".local/**",
      "tests/artifacts/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["**/*.{js,cjs,mjs}"],
    languageOptions: {
      ecmaVersion: "latest",
      globals: { ...globals.node },
    },
  },
  {
    files: ["**/*.js", "**/*.cjs"],
    ignores: [
      "apps/desktop/src/**",
      "apps/desktop/vite.config.js",
      "packages/shared/src/index.js",
    ],
    languageOptions: { sourceType: "commonjs" },
  },
  {
    files: [
      "apps/desktop/electron/setup/setup.js",
      "apps/desktop/public/sw.js",
    ],
    languageOptions: {
      globals: { ...globals.browser, ...globals.serviceworker },
    },
  },
  {
    files: ["apps/desktop/src/**/*.{js,jsx,mjs}"],
    plugins: { react, "react-hooks": reactHooks },
    languageOptions: {
      sourceType: "module",
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: "detect" } },
    rules: {
      "react/jsx-uses-vars": "error",
      "react/jsx-no-undef": "error",
      "react/jsx-uses-react": "error",
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    // Skriptet Playwright ekzekutojnë kod në shfletues (page.evaluate).
    files: ["scripts/**", "tests/**"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    rules: {
      "no-unused-vars": [
        "error",
        { args: "none", caughtErrors: "none", ignoreRestSiblings: true },
      ],
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
];
