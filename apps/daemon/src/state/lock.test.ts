import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { acquireStateLock } from "./lock.ts";

let dir: string;
let path: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "ferro-lock-"));
  path = join(dir, "daemon.lock");
});
afterEach(() => rm(dir, { recursive: true, force: true }));

async function deadPid() {
  const child = spawn(process.execPath, ["-e", ""]);
  await once(child, "exit");
  return child.pid ?? 0;
}

describe("state lock", () => {
  it("writes our pid and removes the file on release", async () => {
    const lock = await acquireStateLock(path);
    expect(await readFile(path, "utf8")).toBe(String(process.pid));
    lock?.release();
    await expect(readFile(path, "utf8")).rejects.toThrow();
  });

  it("refuses while a live process owns it", async () => {
    const first = await acquireStateLock(path);
    expect(await acquireStateLock(path, 150)).toBeUndefined();
    first?.release();
    expect(await acquireStateLock(path, 150)).toBeDefined();
  });

  it("takes over a lock left by a dead process", async () => {
    await writeFile(path, String(await deadPid()));
    expect(await acquireStateLock(path, 150)).toBeDefined();
    expect(await readFile(path, "utf8")).toBe(String(process.pid));
  });
});
