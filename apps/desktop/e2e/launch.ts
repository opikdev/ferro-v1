import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  _electron as electron,
  expect,
  type ElectronApplication,
  type Page,
} from "@playwright/test";

const APP_DIR = join(import.meta.dirname, "..");

export interface LaunchedApp {
  app: ElectronApplication;
  home: string;
  dispose(): Promise<void>;
}

interface LaunchOptions {
  /** Prepares the state folder before the app sees it. */
  seedHome?: (home: string) => void;
  /** A state folder from an earlier launch, kept for the caller to remove. */
  home?: string;
  /** A signed-in agent, or none: the setup a test starts from. */
  agent?: "signedIn" | "none";
}

/** Stands in for Claude Code where its installer puts it, answering as a signed-in copy. */
const FAKE_CLAUDE = `#!/bin/sh
case "$1" in
  --version) echo "2.1.300 (Claude Code)";;
  auth) echo '{"loggedIn":true,"authMethod":"claude.ai","email":"me@example.com","subscriptionType":"max"}';;
esac
`;

/** A home folder of its own, so agents and their sign-ins come from the test, not this Mac. */
function makeUserHome(agent: "signedIn" | "none"): string {
  const userHome = mkdtempSync(join(tmpdir(), "ferro-e2e-user-"));
  if (agent === "signedIn") {
    const bin = join(userHome, ".local", "bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "claude"), FAKE_CLAUDE);
    chmodSync(join(bin, "claude"), 0o755);
  }
  return userHome;
}

/** Only the system's own tools, so no agent installed on this Mac shows up. */
const SYSTEM_PATH = "/usr/bin:/bin:/usr/sbin:/sbin";

/** The built app with its own state and home folders, so a test never touches this Mac's. */
export async function launchApp({
  seedHome,
  home: earlier,
  agent = "signedIn",
}: LaunchOptions = {}): Promise<LaunchedApp> {
  const home = earlier ?? mkdtempSync(join(tmpdir(), "ferro-e2e-"));
  const userHome = makeUserHome(agent);
  seedHome?.(home);
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && entry[0] !== "FERRO_DEV_SERVER_URL",
    ),
  );
  const app = await electron.launch({
    args: [APP_DIR],
    env: { ...env, FERRO_HOME: home, HOME: userHome, PATH: SYSTEM_PATH },
  });
  return {
    app,
    home,
    async dispose() {
      await app.close().catch(() => {});
      rmSync(userHome, { recursive: true, force: true });
      if (!earlier) rmSync(home, { recursive: true, force: true });
    },
  };
}

/** Through both setup steps without adding a project, to the main window. */
export async function finishFirstRun(page: Page): Promise<void> {
  await expect(page.getByText("me@example.com · Max")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expectScreen(page, "home");
}

/** Which screen the window shows, by the name the app gives it rather than its words. */
export async function expectScreen(
  page: Page,
  screen: "starting" | "unavailable" | "settings" | "setup" | "home",
): Promise<void> {
  await expect(page.locator(`main[data-screen="${screen}"]`)).toBeAttached();
}

/** The running daemon's pid, from the lock it holds in the state folder. */
export const daemonPid = (home: string): number =>
  Number(readFileSync(join(home, "daemon.lock"), "utf8"));
