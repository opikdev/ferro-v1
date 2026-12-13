import { describe, expect, it } from "vite-plus/test";

import { addedNote, problemCopy, shortPath, usedLine } from "./project-copy.ts";

const NOW = Date.parse("2026-12-13T12:00:00Z");

describe("project words", () => {
  it("shortens paths in the home folder", () => {
    expect(shortPath("/Users/you/code/ferro")).toBe("~/code/ferro");
    expect(shortPath("/Volumes/work/ferro")).toBe("/Volumes/work/ferro");
  });

  it("says how often and how lately a folder was used", () => {
    expect(usedLine("2026-12-11T12:00:00Z", NOW)).toBe("Used 2 days ago");
    expect(usedLine("2026-12-13T11:59:30Z", NOW)).toBe("Used just now");
  });

  it("explains a folder added through its repository or main checkout", () => {
    expect(addedNote("ferro", "parent")).toBe("Added ferro, the repository this folder is in");
    expect(addedNote("ferro", "worktree")).toBe("Added ferro from its main checkout");
    expect(addedNote("ferro", "folder")).toBeUndefined();
  });

  it("offers the fix each problem has, and none where there is none", () => {
    expect(problemCopy({ kind: "notRepository", path: "/x" }).button).toMatchObject({
      fix: "initGit",
    });
    expect(problemCopy({ kind: "bare", path: "/x" }).button).toBeUndefined();
    expect(problemCopy({ kind: "gitMissing" }).button).toMatchObject({ kind: "installGit" });
  });
});
