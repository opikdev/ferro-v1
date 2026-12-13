import { chmod, mkdir } from "node:fs/promises";
import { join } from "node:path";

const PRIVATE_DIR_MODE = 0o700;

export interface HomePaths {
  root: string;
  logs: string;
  lock: string;
}

/** Creates the state folder readable by the user only, even if it already existed. */
export async function prepareHome(root: string): Promise<HomePaths> {
  const logs = join(root, "logs");
  await mkdir(logs, { recursive: true, mode: PRIVATE_DIR_MODE });
  await chmod(root, PRIVATE_DIR_MODE);
  await chmod(logs, PRIVATE_DIR_MODE);
  return { root, logs, lock: join(root, "daemon.lock") };
}
