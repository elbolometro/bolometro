// Tests en Node por defecto; los del DOM declaran `// @vitest-environment happy-dom`.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    root: ".",
    environment: "node",
    setupFiles: ["tests-js/helpers/load-en.js"],
    include: ["tests-js/**/*.test.js"],
  },
});
