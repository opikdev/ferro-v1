import { describe, expect, it } from "vite-plus/test";

import { mockAgent, readyStatus } from "../../mock/fixtures.ts";
import { canContinue, startLabel } from "./first-run-steps.ts";

const ready = mockAgent("claude", readyStatus("claude"));
const signedOut = mockAgent("codex", { status: "signedOut", version: "0.177.4" });
const unknown = mockAgent("codex", { status: "unknown", version: "0.177.4", detail: "timeout" });

describe("first run", () => {
  it("goes on once one agent can run, counting a check that couldn't finish", () => {
    expect(canContinue([signedOut])).toBe(false);
    expect(canContinue([signedOut, ready])).toBe(true);
    expect(canContinue([unknown])).toBe(true);
  });

  it("starts with or without projects, naming what it adds", () => {
    expect(startLabel(0)).toBe("Start");
    expect(startLabel(1)).toBe("Add 1 project and start");
    expect(startLabel(3)).toBe("Add 3 projects and start");
  });
});
