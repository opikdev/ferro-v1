import { access, stat } from "node:fs/promises";
import { dirname, join } from "node:path";

import type { NewProjectProblem } from "@ferro/protocol/projects";

/** Folders people keep their code in, most specific first, for when no project says where. */
const CODE_FOLDERS = ["Developer", "Projects", "projects", "Code", "code", "src", "dev", "GitHub"];

const isFolder = (path: string) =>
  stat(path).then(
    (info) => info.isDirectory(),
    () => false,
  );
const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/** The folder a new project would take: free, inside a folder that's there. */
export async function newFolder(
  parent: string,
  name: string,
): Promise<{ ok: true; path: string } | { ok: false; problem: NewProjectProblem; detail: string }> {
  if (!(await isFolder(parent))) return { ok: false, problem: "noParent", detail: parent };
  const path = join(parent, name);
  if (await exists(path)) return { ok: false, problem: "exists", detail: path };
  return { ok: true, path };
}

/** Where the user keeps code: beside most of their projects, else a usual code folder, else home. */
export async function defaultLocation(paths: readonly string[], home: string): Promise<string> {
  const counts = new Map<string, number>();
  for (const path of paths) counts.set(dirname(path), (counts.get(dirname(path)) ?? 0) + 1);
  const byUse = [...counts.entries()].toSorted(([, a], [, b]) => b - a).map(([parent]) => parent);
  const candidates = [...byUse, ...CODE_FOLDERS.map((name) => join(home, name))];
  for (const candidate of candidates) {
    // oxlint-disable-next-line no-await-in-loop -- the first folder that exists wins
    if (await isFolder(candidate)) return candidate;
  }
  return home;
}
