import { readFileSync, unlinkSync } from "node:fs";
import { open, readFile, unlink } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const RETRY_MS = 100;
/** Long enough for a daemon being replaced to finish its own shutdown. */
const WAIT_FOR_OWNER_MS = 3_000;

export interface StateLock {
  release(): void;
}

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
};

const errorCode = (error: unknown) =>
  error instanceof Error && "code" in error ? error.code : undefined;

async function readOwner(path: string): Promise<number | undefined> {
  try {
    const pid = Number.parseInt(await readFile(path, "utf8"), 10);
    return Number.isInteger(pid) ? pid : undefined;
  } catch {
    return undefined;
  }
}

async function tryCreate(path: string): Promise<StateLock | undefined> {
  try {
    const file = await open(path, "wx", 0o600);
    await file.writeFile(String(process.pid));
    await file.close();
  } catch (error) {
    if (errorCode(error) === "EEXIST") return undefined;
    throw error;
  }
  const release = () => {
    try {
      if (readFileSync(path, "utf8") === String(process.pid)) unlinkSync(path);
    } catch {
      // Already gone.
    }
  };
  process.once("exit", release);
  return { release };
}

async function acquire(path: string, deadline: number): Promise<StateLock | undefined> {
  const lock = await tryCreate(path);
  if (lock) return lock;
  const owner = await readOwner(path);
  if (owner === undefined || !isAlive(owner)) {
    await unlink(path).catch(() => {});
  } else if (Date.now() >= deadline) {
    return undefined;
  } else {
    await sleep(RETRY_MS);
  }
  return acquire(path, deadline);
}

/**
 * One daemon per state folder: two would race on the same worktrees and thread logs.
 * A lock left by a dead process is taken over; a live owner is waited for, then refused.
 */
export const acquireStateLock = (
  path: string,
  waitMs = WAIT_FOR_OWNER_MS,
): Promise<StateLock | undefined> => acquire(path, Date.now() + waitMs);
