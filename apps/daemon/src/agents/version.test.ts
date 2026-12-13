import { describe, expect, it } from "vite-plus/test";

import { compareVersions, parseVersion } from "./version.ts";

describe("versions", () => {
  it.each([
    ["2.1.346 (Claude Code)", "2.1.346"],
    ["codex-cli 0.177.4", "0.177.4"],
    ["1.5.30\n", "1.5.30"],
    ["0.75.0-nightly.20261213.g2ecf9dce4", "0.75.0-nightly.20261213.g2ecf9dce4"],
    ["no version here", undefined],
  ])("parses %j", (output, version) => {
    expect(parseVersion(output)).toBe(version);
  });

  it("orders versions, prereleases before their release", () => {
    expect(compareVersions("2.1.10", "2.1.9")).toBeGreaterThan(0);
    expect(compareVersions("1.5.16", "1.5.16")).toBe(0);
    expect(compareVersions("1.0.0-rc.1", "1.0.0")).toBeLessThan(0);
    expect(compareVersions("1.0.0-rc.10", "1.0.0-rc.2")).toBeGreaterThan(0);
  });
});
