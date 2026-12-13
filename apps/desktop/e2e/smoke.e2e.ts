import { expect, test } from "@playwright/test";

import { daemonPid, finishFirstRun, launchApp, type LaunchedApp } from "./launch.ts";

const DAEMON_EXIT_MS = 5_000;

const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await launched.dispose();
});

test("opens a window connected to a running daemon", async () => {
  const page = await launched.app.firstWindow();
  await finishFirstRun(page);
  expect(page.url()).toBe("app://ferro/index.html");
});

test("keeps the renderer sandboxed", async () => {
  const page = await launched.app.firstWindow();
  await finishFirstRun(page);
  const reach = await page.evaluate(() => ({
    require: typeof Reflect.get(globalThis, "require"),
    process: typeof Reflect.get(globalThis, "process"),
    bridge: Object.keys(Reflect.get(globalThis, "ferro") ?? {}).toSorted(),
    // Electron's webview element exposes this; a disabled tag is a plain element.
    webview: "getWebContentsId" in document.createElement("webview"),
  }));
  expect(reach).toEqual({
    require: "undefined",
    process: "undefined",
    bridge: ["app", "daemon", "files", "window"],
    webview: false,
  });
  const csp = await page.evaluate(async () => {
    const response = await fetch(location.href);
    return response.headers.get("content-security-policy");
  });
  expect(csp).toContain("default-src 'self'");
});

test("stops the daemon when the app quits", async () => {
  const page = await launched.app.firstWindow();
  await finishFirstRun(page);
  const pid = daemonPid(launched.home);
  expect(isRunning(pid)).toBe(true);

  await launched.app.close();
  await expect.poll(() => isRunning(pid), { timeout: DAEMON_EXIT_MS }).toBe(false);
});
