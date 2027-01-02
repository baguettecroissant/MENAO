import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
      // Un `as Route` coûte plus d'une demi-seconde à `tsc` : des minutes pour tout le site.
      "no-restricted-syntax": [
        "error",
        {
          selector: 'TSAsExpression > TSTypeReference[typeName.name="Route"]',
          message: "Écrire `as AnyRoute` (@/lib/route) : même effet, vérification rapide.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    // Sorties de build Cloudflare (OpenNext, wrangler).
    ".open-next/**",
    ".wrangler/**",
  ]),
]);
