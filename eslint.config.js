import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "dist-web/**",
      "node_modules/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  { files: ["**/*.ts"], extends: [tseslint.configs.recommended] },
);
