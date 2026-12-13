import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { findCopies, installKind } from "./locate.ts";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ferro-locate-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const program = (dir: string, name: string, mode = 0o755) => {
  mkdirSync(join(root, dir), { recursive: true });
  const path = join(root, dir, name);
  writeFileSync(path, "#!/bin/sh\n");
  chmodSync(path, mode);
  return path;
};

describe("finding copies", () => {
  it("lists each real file once, in PATH order, skipping non-executables", async () => {
    const real = program("versions", "claude");
    mkdirSync(join(root, "a"));
    symlinkSync(real, join(root, "a", "claude"));
    program("b", "claude");
    program("c", "claude", 0o644);
    const path = ["a", "versions", "b", "c"].map((dir) => join(root, dir)).join(":");

    const copies = await findCopies("claude", path);
    expect(copies.map((copy) => copy.path)).toEqual([
      join(root, "a", "claude"),
      join(root, "b", "claude"),
    ]);
  });

  it("tells install kinds apart by where the real file lives", () => {
    const home = "/Users/me";
    expect(installKind("/opt/homebrew/Caskroom/claude-code/2.1.0/claude", home)).toBe("homebrew");
    expect(installKind("/Users/me/.nvm/versions/node/v24/lib/node_modules/x/bin", home)).toBe(
      "npm",
    );
    expect(installKind("/Users/me/.local/share/claude/versions/2.1.346", home)).toBe("native");
    expect(installKind("/usr/local/bin/agy", home)).toBe("other");
  });
});
