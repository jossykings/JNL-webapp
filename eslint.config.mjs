import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettierConfig from "eslint-config-prettier";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Pre-existing legacy Express app and unrelated tooling artifacts;
    // not part of the Next.js app and out of scope for linting.
    "legacy/**",
    ".freebuff/**",
  ]),
  // Must be last so it overrides stylistic rules that conflict with Prettier.
  prettierConfig,
]);

export default eslintConfig;
