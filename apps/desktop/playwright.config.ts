import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.e2e.ts",
  // One Electron app at a time: each owns a window, a daemon and a state lock.
  workers: 1,
  timeout: 60_000,
  reporter: process.env["CI"] ? [["github"], ["list"]] : "list",
});
