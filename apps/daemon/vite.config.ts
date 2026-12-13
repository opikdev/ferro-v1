import { defineConfig } from "vite-plus";

export default defineConfig({
  test: { setupFiles: ["src/testing/no-leaks.ts"] },
});
