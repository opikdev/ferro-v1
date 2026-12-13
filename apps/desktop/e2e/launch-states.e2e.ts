import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { launchApp, type LaunchedApp } from "./launch.ts";

/** The daemon waits this long for a live lock owner before it gives up, plus start-up slack. */
const LOCK_GIVE_UP_MS = 10_000;

let launched: LaunchedApp | undefined;
test.afterEach(async () => {
  await launched?.dispose();
});

const daemonPid = async (page: Page) => Number(await page.getByText(/^\d+$/).textContent());

test("keeps the screen and shows a notice while the daemon restarts", async () => {
  launched = await launchApp();
  const page = await launched.app.firstWindow();
  await expect(page.getByText("Connected")).toBeVisible();
  const pid = await daemonPid(page);

  process.kill(pid, "SIGKILL");
  await expect(page.getByRole("status").filter({ hasText: "Reconnecting" })).toBeVisible();
  await expect(page.getByText("Daemon connection")).toBeVisible();

  await expect(page.getByText("Connected")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Reconnecting" })).toHaveCount(0);
  expect(await daemonPid(page)).not.toBe(pid);
});

test("explains a locked data folder and recovers on Try again", async () => {
  // A live process that isn't a daemon holds the lock: this test runner.
  launched = await launchApp({
    seedHome: (home) => writeFileSync(join(home, "daemon.lock"), String(process.pid)),
  });
  const page = await launched.app.firstWindow();
  await expect(page.getByText("Ferro's data is in use")).toBeVisible({ timeout: LOCK_GIVE_UP_MS });
  await expect(page.getByRole("button", { name: "Show logs" })).toBeVisible();

  rmSync(join(launched.home, "daemon.lock"));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Connected")).toBeVisible();
});
