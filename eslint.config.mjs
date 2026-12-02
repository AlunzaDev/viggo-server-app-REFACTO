import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

const layerRule = (message, layers, packages = [], packagePatterns = []) => ({
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        { group: layers.flatMap((layer) => [`**/${layer}`, `**/${layer}/**`]), message },
        ...packagePatterns.map((group) => ({ group: [group], message })),
      ],
      paths: packages.map((name) => ({ name, message })),
    },
  ],
});

export default defineConfig(
  { ignores: ["dist", "node_modules", "public", "src/generated", "coverage", "**/*.js", "**/*.mjs"] },
  {
    files: ["src/**/*.ts", "tests/**/*.ts", "scripts/**/*.ts"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.node, ...globals.es2021 },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", {
        argsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
      }],
    },
  },
  { files: ["src/**/*.ts"], rules: { "@typescript-eslint/no-explicit-any": "error" } },
  { files: ["tests/**/*.ts", "**/*.test.ts"], rules: { "@typescript-eslint/no-explicit-any": "off" } },
  {
    files: ["src/domain/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: layerRule(
      "domain no depende de otras capas, código generado ni paquetes técnicos (docs/arquitectura.md).",
      ["infrastructure", "presentation", "data", "config", "generated"],
      ["express", "@prisma/client", "@prisma/adapter-pg", "pg", "stripe", "multer", "jsonwebtoken", "bcryptjs", "nodemailer"],
      ["@prisma/*"],
    ),
  },
  {
    files: ["src/infrastructure/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: layerRule("infrastructure implementa contratos de domain y no conoce presentation (docs/arquitectura.md).", ["presentation"]),
  },
  {
    files: ["src/presentation/services/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: layerRule(
      "presentation/services contiene negocio y no conoce HTTP, infraestructura ni base de datos (docs/arquitectura.md).",
      ["infrastructure", "data", "generated"],
      ["express", "@prisma/client", "@prisma/adapter-pg", "pg"],
      ["@prisma/*"],
    ),
  },
  {
    files: ["src/config/**/*.ts", "src/data/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: layerRule("config y data no dependen de presentation (docs/arquitectura.md).", ["presentation"]),
  },
);
