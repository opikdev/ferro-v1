import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { expectScreen, finishFirstRun, launchApp, type LaunchedApp } from "./launch.ts";

let launched: LaunchedApp | undefined;
test.afterEach(async () => {
  await launched?.dispose();
});

test("starts without a project, and the next launch goes straight in", async () => {
  const home = mkdtempSync(join(tmpdir(), "ferro-e2e-"));
  try {
    launched = await launchApp({ home });
    const page = await launched.app.firstWindow();
    await expect(page.getByRole("heading", { name: "Welcome to Ferro" })).toBeVisible();
    await finishFirstRun(page);
    await launched.dispose();

    launched = await launchApp({ home });
    const again = await launched.app.firstWindow();
    await expectScreen(again, "home");
    await expect(again.getByRole("heading", { name: "Welcome to Ferro" })).toHaveCount(0);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("waits for an AI account before going on", async () => {
  launched = await launchApp({ agent: "none" });
  const page = await launched.app.firstWindow();
  await expect(page.getByText("Connect one AI account to continue")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Install Claude" })).toBeVisible();
});
