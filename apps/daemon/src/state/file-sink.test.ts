import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { createFileSink } from "./file-sink.ts";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "ferro-log-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("file sink", () => {
  it("rotates by size and keeps three old files", async () => {
    const write = createFileSink(join(dir, "daemon.log"), 10);
    for (const line of ["aaaaaaa", "bbbbbbb", "ccccccc", "ddddddd", "eeeeeee"]) write(line);
    expect((await readdir(dir)).toSorted()).toEqual([
      "daemon.1.log",
      "daemon.2.log",
      "daemon.3.log",
      "daemon.log",
    ]);
    expect(await readFile(join(dir, "daemon.log"), "utf8")).toBe("eeeeeee\n");
    expect(await readFile(join(dir, "daemon.3.log"), "utf8")).toBe("bbbbbbb\n");
  });
});
