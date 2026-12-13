import type { DatabaseSync } from "node:sqlite";

import { ProjectId } from "@ferro/protocol/ids";
import { TileColour } from "@ferro/protocol/projects";
import { z } from "zod";

/** A folder's identity on disk; paths alone miss case-only differences on macOS. */
export interface FolderIdentity {
  device: string;
  inode: string;
}

const Row = z.object({
  id: ProjectId,
  name: z.string(),
  path: z.string(),
  device: z.string(),
  inode: z.string(),
  default_branch: z.string(),
  root_commit: z.string(),
  colour: TileColour,
  letters: z.string(),
  added_at: z.string(),
  last_used_at: z.string().nullable(),
  removed_at: z.string().nullable(),
});

export interface StoredProject extends FolderIdentity {
  id: ProjectId;
  name: string;
  path: string;
  defaultBranch: string;
  rootCommit: string;
  colour: TileColour;
  letters: string;
  addedAt: string;
  removedAt: string | null;
}

const fromRow = (row: z.infer<typeof Row>): StoredProject => ({
  id: row.id,
  name: row.name,
  path: row.path,
  device: row.device,
  inode: row.inode,
  defaultBranch: row.default_branch,
  rootCommit: row.root_commit,
  colour: row.colour,
  letters: row.letters,
  addedAt: row.added_at,
  removedAt: row.removed_at,
});

const COLUMNS = [
  ["name", "name"],
  ["path", "path"],
  ["device", "device"],
  ["inode", "inode"],
  ["defaultBranch", "default_branch"],
  ["rootCommit", "root_commit"],
  ["colour", "colour"],
  ["letters", "letters"],
  ["removedAt", "removed_at"],
] as const;
type Editable = Partial<Pick<StoredProject, (typeof COLUMNS)[number][0]>>;

export class ProjectStore {
  #db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  /** Projects in use, most recently used first. */
  active(): StoredProject[] {
    return this.#select("where removed_at is null order by coalesce(last_used_at, added_at) desc");
  }

  get(id: ProjectId): StoredProject | undefined {
    return this.#select("where id = ?", id)[0];
  }

  /** The project at this folder, removed or not, by path or by the folder's identity. */
  find(path: string, folder: FolderIdentity): StoredProject | undefined {
    return this.#select(
      "where path = ? or (device = ? and inode = ?) order by removed_at is not null",
      path,
      folder.device,
      folder.inode,
    )[0];
  }

  insert(project: Omit<StoredProject, "removedAt">) {
    this.#db
      .prepare(
        `insert into projects (id, name, path, device, inode, default_branch, root_commit, colour,
           letters, added_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        project.id,
        project.name,
        project.path,
        project.device,
        project.inode,
        project.defaultBranch,
        project.rootCommit,
        project.colour,
        project.letters,
        project.addedAt,
      );
  }

  update(id: ProjectId, change: Editable) {
    const changed = COLUMNS.filter(([key]) => change[key] !== undefined);
    if (changed.length === 0) return;
    const assignments = changed.map(([, column]) => `${column} = ?`);
    this.#db
      .prepare(`update projects set ${assignments.join(", ")} where id = ?`)
      .run(...changed.map(([key]) => change[key] ?? null), id);
  }

  touch(id: ProjectId, at: string) {
    this.#db.prepare("update projects set last_used_at = ? where id = ?").run(at, id);
  }

  #select(clause: string, ...params: string[]): StoredProject[] {
    return this.#db
      .prepare(`select * from projects ${clause}`)
      .all(...params)
      .map((row) => fromRow(Row.parse(row)));
  }
}
