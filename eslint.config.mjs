import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  // Generated Android/Next output and local snapshot files are not source code.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "android/**/build/**",
    "android/.gradle/**",
    "android/.idea/**",
    ".idea/**",
    "**/*.before-*.ts",
    "**/*.before-*.tsx",
    "lint-*.txt",
  ]),

  // The repository predates the stricter React 19 / Next 16 lint defaults.
  // Keep these findings visible as warnings while existing flows are migrated
  // incrementally; TypeScript strict mode and production build remain hard gates.
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/ban-ts-comment": "warn",
      "@typescript-eslint/no-require-imports": "warn",
      "react/no-unescaped-entities": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "prefer-const": "warn",
    },
  },
]);

export default eslintConfig;
