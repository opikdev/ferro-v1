import { constants } from "node:fs";
import { access, realpath } from "node:fs/promises";
import { delimiter, join } from "node:path";

import type { InstallKind } from "@ferro/protocol/agents";

export interface FoundCopy {
  /** Where it was found, which is what runs: a symlink keeps its install's update path. */
  path: string;
  realPath: string;
  dir: string;
}

const isExecutable = async (path: string) => {
  try {
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
};

/** Every copy of `binary` on PATH, in PATH order, one per real file. */
export async function findCopies(binary: string, path: string): Promise<FoundCopy[]> {
  const dirs = path.split(delimiter).filter((dir) => dir.startsWith("/"));
  const candidates = await Promise.all(
    dirs.map(async (dir): Promise<FoundCopy | undefined> => {
      const candidate = join(dir, binary);
      if (!(await isExecutable(candidate))) return undefined;
      const real = await realpath(candidate).catch(() => candidate);
      return { path: candidate, realPath: real, dir };
    }),
  );
  const seen = new Set<string>();
  return candidates.filter((copy): copy is FoundCopy => {
    if (!copy || seen.has(copy.realPath)) return false;
    seen.add(copy.realPath);
    return true;
  });
}

const HOMEBREW_MARKERS = ["/Caskroom/", "/Cellar/", "/opt/homebrew/", "/Homebrew/"];

/** Read from where the real file lives, since that decides how it updates. */
export function installKind(realPath: string, home: string): InstallKind {
  if (HOMEBREW_MARKERS.some((marker) => realPath.includes(marker))) return "homebrew";
  if (realPath.includes("/node_modules/")) return "npm";
  if (realPath.startsWith(join(home, ".local")) || realPath.startsWith(join(home, ".codex"))) {
    return "native";
  }
  return "other";
}
