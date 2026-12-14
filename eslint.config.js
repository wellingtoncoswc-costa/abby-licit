import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["node_modules/", "dados/", ".remember/", "**/dist/", "apps/web/public/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    // Toda chamada de IA passa por packages/core/src/ia (custo, teto e registro).
    files: ["**/*.{ts,tsx}"],
    ignores: ["packages/core/src/ia/**", "spike/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@anthropic-ai/*"], message: "Use o cliente de IA em packages/core/src/ia (chamar)." }] },
      ],
    },
  },
);
