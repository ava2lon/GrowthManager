import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";
import js from "@eslint/js";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

export default [
  { ignores: [".next/**", "node_modules/**", "dist/**", "build/**", "*.config.*", "coverage/**", ".turbo/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];
