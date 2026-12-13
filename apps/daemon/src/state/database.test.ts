import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { openDatabase, Settings } from "./database.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ferro-db-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("database", () => {
  it("migrates once and keeps settings across reopening", () => {
    const path = join(dir, "ferro.db");
    const first = openDatabase(path);
    new Settings(first).set("firstRun", { finished: true });
    first.close();

    const second = openDatabase(path);
    const settings = new Settings(second);
    expect(settings.get("firstRun", z.object({ finished: z.boolean() }))).toEqual({
      finished: true,
    });
    settings.set("firstRun", undefined);
    expect(settings.get("firstRun", z.unknown())).toBeUndefined();
    second.close();
  });

  it("ignores a stored value that no longer fits its schema", () => {
    const db = openDatabase(join(dir, "ferro.db"));
    const settings = new Settings(db);
    settings.set("path", 42);
    expect(settings.get("path", z.string())).toBeUndefined();
    db.close();
  });
});
