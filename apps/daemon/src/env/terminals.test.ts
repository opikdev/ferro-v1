import { describe, expect, it } from "vite-plus/test";

import { probeTerminals } from "./terminals.ts";

describe("terminal probe", () => {
  it("spawns a pty with the native module", async () => {
    expect(await probeTerminals({ PATH: "/usr/bin:/bin" })).toBe(true);
  });
});
