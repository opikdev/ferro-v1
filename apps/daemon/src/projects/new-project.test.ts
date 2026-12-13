import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { defaultLocation, newFolder } from "./new-project.ts";

describe("where new projects go", () => {
  let home: string;
  beforeEach(() => {
    home = realpathSync(mkdtempSync(join(tmpdir(), "ferro-location-")));
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  it("goes beside most of the user's projects", async () => {
    mkdirSync(join(home, "work", "a"), { recursive: true });
    mkdirSync(join(home, "Projects"));
    const paths = [join(home, "work", "a"), join(home, "work", "b"), join(home, "Projects", "c")];
    expect(await defaultLocation(paths, home)).toBe(join(home, "work"));
  });

  it("falls back to a usual code folder, then home", async () => {
    expect(await defaultLocation([], home)).toBe(home);
    mkdirSync(join(home, "Developer"));
    expect(await defaultLocation([], home)).toBe(join(home, "Developer"));
  });

  it("takes only a free folder inside one that's there", async () => {
    mkdirSync(join(home, "taken"));
    expect(await newFolder(home, "fresh")).toEqual({ ok: true, path: join(home, "fresh") });
    expect(await newFolder(home, "taken")).toMatchObject({ ok: false, problem: "exists" });
    expect(await newFolder(join(home, "gone"), "x")).toMatchObject({
      ok: false,
      problem: "noParent",
    });
  });
});
