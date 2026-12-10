import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

const layerRule = (message, layers, packages = [], packagePatterns = [], extraPatterns = []) => ({
  "no-restricted-imports": [
    "error",
    {
      patterns: [
        { group: layers.flatMap((layer) => [`**/${layer}`, `**/${layer}/**`]), message },
        ...packagePatterns.map((group) => ({ group: [group], message })),
        ...extraPatterns,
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
      ["application", "infrastructure", "presentation", "data", "config", "generated"],
      ["express", "@prisma/client", "@prisma/adapter-pg", "pg", "stripe", "multer", "jsonwebtoken", "bcryptjs", "nodemailer"],
      ["@prisma/*"],
    ),
  },
  {
    files: ["src/infrastructure/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: layerRule("infrastructure implementa contratos de domain y no conoce application ni presentation (docs/arquitectura.md).", ["application", "presentation"]),
  },
  {
    files: ["src/application/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: layerRule(
      "application usa contratos y policies de domain; no conoce HTTP, infraestructura ni base de datos (docs/arquitectura.md).",
      ["infrastructure", "presentation", "data", "generated"],
      ["express", "@prisma/client", "@prisma/adapter-pg", "pg", "stripe", "nodemailer", "bcryptjs", "jsonwebtoken", "web-push"],
      ["@prisma/*"],
      [
        {
          regex: "(?:^|/)config(?:/index)?$",
          allowImportNames: [
            "envs",
            "logger",
            "emailValidationHTML",
            "emailValidationSuccessHtml",
            "resetPasswordEmailHtml",
            "resetPasswordExpiredHtml",
            "resetPasswordPageHtml",
          ],
          message: "application solo importa de config las variables de entorno (envs), el logger y las plantillas de correo (docs/arquitectura.md).",
        },
        ...["bcrypt", "jwt", "stripe", "project-image", "user-image"].map((plugin) => ({
          group: [`**/config/plugins/${plugin}.plugin`, `**/config/plugins/${plugin}.plugin.*`],
          message: `application no importa ${plugin}.plugin; usa un puerto de domain/ports (docs/arquitectura.md).`,
        })),
      ],
    ),
  },
  {
    files: ["src/config/**/*.ts", "src/data/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: layerRule("config y data no dependen de presentation (docs/arquitectura.md).", ["presentation"]),
  },
  {
    files: ["src/**/*.ts"],
    ignores: ["src/config/plugins/logger.plugin.ts"],
    rules: { "no-console": "error" },
  },
);
