import { DatabaseSync } from "node:sqlite";

import { z } from "zod";

/**
 * Each entry upgrades the schema by one version; never edit one that has shipped, add another.
 * `user_version` records how many have run.
 */
const MIGRATIONS = [
  `create table projects (
     id text primary key,
     name text not null,
     path text not null unique,
     device text not null,
     inode text not null,
     default_branch text not null,
     root_commit text not null,
     colour text not null,
     letters text not null,
     added_at text not null,
     last_used_at text,
     removed_at text
   );
   create table settings (key text primary key, value text not null);`,
];

const VersionRow = z.object({ user_version: z.number() });
const ValueRow = z.object({ value: z.string() }).optional();

const userVersion = (db: DatabaseSync) =>
  VersionRow.parse(db.prepare("pragma user_version").get()).user_version;

/** Opens Ferro's database, bringing its schema up to date in one transaction per step. */
export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec("pragma journal_mode = wal; pragma foreign_keys = on;");
  for (let version = userVersion(db); version < MIGRATIONS.length; version += 1) {
    db.exec("begin");
    try {
      db.exec(MIGRATIONS[version] ?? "");
      db.exec(`pragma user_version = ${version + 1}`);
      db.exec("commit");
    } catch (error) {
      db.exec("rollback");
      throw error;
    }
  }
  return db;
}

/** Small values that aren't worth a table: first-run state, chosen agent paths. */
export class Settings {
  #db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  get<T>(key: string, schema: z.ZodType<T>): T | undefined {
    const row = ValueRow.parse(
      this.#db.prepare("select value from settings where key = ?").get(key),
    );
    if (!row) return undefined;
    const parsed = schema.safeParse(JSON.parse(row.value));
    return parsed.success ? parsed.data : undefined;
  }

  set(key: string, value: unknown) {
    if (value === undefined) {
      this.#db.prepare("delete from settings where key = ?").run(key);
      return;
    }
    this.#db
      .prepare(
        "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value",
      )
      .run(key, JSON.stringify(value));
  }
}
