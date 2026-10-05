import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const WARNING_RULES = new Set([
  "@typescript-eslint/no-explicit-any",
  "@typescript-eslint/ban-ts-comment",
  "@typescript-eslint/no-require-imports",
  "react/no-unescaped-entities",
  "react-hooks/set-state-in-effect",
  "react-hooks/preserve-manual-memoization",
  "react-hooks/immutability",
  "react-hooks/purity",
  "react-hooks/refs",
]);

function relaxExistingRules(configs) {
  return configs.map((config) => {
    if (!config.rules) return config;

    const rules = { ...config.rules };

    for (const ruleName of WARNING_RULES) {
      if (Object.prototype.hasOwnProperty.call(rules, ruleName)) {
        rules[ruleName] = "warn";
      }
    }

    return {
      ...config,
      rules,
    };
  });
}

const eslintConfig = defineConfig([
  ...relaxExistingRules(nextVitals),
  ...relaxExistingRules(nextTs),

  globalIgnores([
    ".next/**",
    "vendor/**",
    ".vercel/**",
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

  {
    rules: {
      "prefer-const": "warn",
    },
  },
]);

export default eslintConfig;