import { describe, expect, it } from "vite-plus/test";

import { cloneProgress } from "./clone-progress.ts";

describe("clone progress", () => {
  it("waits on the connection before git counts anything", () => {
    expect(cloneProgress("Cloning into 'web'...\r\n")).toEqual({ label: "Connecting" });
  });

  it("follows git's last phase across the whole bar", () => {
    const receiving =
      "Cloning into 'web'...\r\nReceiving objects:  10% (1/10)\rReceiving objects:  60% (6/10)";
    expect(cloneProgress(receiving)).toEqual({ label: "Downloading", percent: 51 });
    expect(cloneProgress(`${receiving}, done.\r\nResolving deltas: 100% (4/4), done.`)).toEqual({
      label: "Unpacking",
      percent: 95,
    });
  });
});
