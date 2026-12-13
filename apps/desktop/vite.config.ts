import { fileURLToPath } from "node:url";

import babel from "@rolldown/plugin-babel";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vite-plus";

const APP_DIR = fileURLToPath(new URL(".", import.meta.url));
const OUT = "dist-electron";
const NODE_TARGET = "node24";
const isElectron = (id: string) => id === "electron" || id.startsWith("electron/");
/** Native: loaded from node_modules (unpacked from the ASAR) in the packaged app. */
const isNative = (id: string) => id === "node-pty" || id.startsWith("node-pty/");
const isBuiltin = (id: string) => id.startsWith("node:");

const bundled = {
  dts: false,
  sourcemap: true,
  outDir: OUT,
  platform: "node",
  target: NODE_TARGET,
  outputOptions: { codeSplitting: false },
} as const;

export default defineConfig({
  root: `${APP_DIR}/src/renderer`,
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  resolve: { alias: { "@": `${APP_DIR}/src/renderer` } },
  server: { port: 5733, strictPort: true },
  build: { outDir: `${APP_DIR}/dist/renderer`, emptyOutDir: true },
  test: {
    // The renderer is Vite's root; tests live across main, preload and renderer.
    root: APP_DIR,
    projects: [
      { extends: true, test: { name: "unit", include: ["src/**/*.test.ts"] } },
      {
        extends: true,
        plugins: [storybookTest({ configDir: `${APP_DIR}/.storybook` })],
        test: {
          name: "storybook",
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
  pack: [
    {
      ...bundled,
      entry: { main: "src/main/index.ts" },
      format: "esm",
      clean: true,
      deps: {
        alwaysBundle: (id) => !isBuiltin(id) && !isElectron(id),
        neverBundle: isElectron,
        // The build fails if anything else from node_modules ends up in the bundle.
        onlyBundle: ["zod"],
      },
    },
    {
      ...bundled,
      // Sandboxed preloads must be one CommonJS file with no imports but electron.
      entry: { preload: "src/preload/index.ts" },
      format: "cjs",
      clean: false,
      deps: {
        alwaysBundle: (id) => !isBuiltin(id) && !isElectron(id),
        neverBundle: isElectron,
        onlyBundle: [],
      },
    },
    {
      ...bundled,
      entry: { daemon: "../daemon/src/main.ts" },
      format: "esm",
      clean: false,
      deps: {
        alwaysBundle: (id) => !isBuiltin(id) && !isNative(id),
        neverBundle: isNative,
        onlyBundle: ["zod", "ws", "yaml", "smol-toml"],
      },
    },
  ],
});
