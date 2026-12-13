import { fileURLToPath } from "node:url";

import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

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
  root: "src/renderer",
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("src/renderer", import.meta.url)) } },
  server: { port: 5733, strictPort: true },
  build: { outDir: "../../dist/renderer", emptyOutDir: true },
  test: {
    // The renderer is Vite's root; tests live across main, preload and renderer.
    root: fileURLToPath(new URL(".", import.meta.url)),
    include: ["src/**/*.test.ts"],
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
      },
    },
  ],
});
