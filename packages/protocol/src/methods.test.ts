import { describe, expect, it } from "vite-plus/test";

import { Agent } from "./agents.ts";
import { DaemonEvent } from "./events.ts";
import { METHODS } from "./methods.ts";
import { Inspection, ProjectConfigChange, tileLetters } from "./projects.ts";

describe("agent schemas", () => {
  it("never carries sign-in details for an agent that isn't ready", () => {
    expect(
      Agent.safeParse({
        id: "claude",
        status: { status: "signedOut", version: "2.1.0", account: "me@example.com" },
        installCommand: "curl -fsSL https://claude.ai/install.sh | bash",
        otherCopies: [],
        outsideShellPath: false,
      }).data?.status,
    ).toEqual({ status: "signedOut", version: "2.1.0" });
  });

  it("rejects an agent Ferro doesn't run", () => {
    expect(
      METHODS["agents.run"].params.safeParse({ agent: "gemini", action: "install" }).success,
    ).toBe(false);
  });
});

describe("project schemas", () => {
  it("tells inspection cases apart by kind", () => {
    expect(Inspection.parse({ kind: "gitMissing" })).toEqual({ kind: "gitMissing" });
    expect(Inspection.safeParse({ kind: "repository", root: "/r" }).success).toBe(false);
  });

  it("keeps names within 1 to 60 characters, trimmed", () => {
    const update = METHODS["projects.update"].params;
    expect(update.parse({ projectId: "p", name: "  ferro  " }).name).toBe("ferro");
    expect(update.safeParse({ projectId: "p", name: "   " }).success).toBe(false);
    expect(update.safeParse({ projectId: "p", name: "x".repeat(61) }).success).toBe(false);
  });

  it("distinguishes clearing a setting from leaving it", () => {
    expect(ProjectConfigChange.parse({ projectId: "p", setup: null })).toEqual({
      projectId: "p",
      setup: null,
    });
    expect(ProjectConfigChange.parse({ projectId: "p" })).toEqual({ projectId: "p" });
  });
});

describe("events", () => {
  it("carries terminal output and exits", () => {
    expect(
      DaemonEvent.parse({ type: "terminal.output", terminalId: "t", data: "hi" }),
    ).toMatchObject({
      data: "hi",
    });
    expect(
      DaemonEvent.parse({ type: "terminal.exit", terminalId: "t", exitCode: null }),
    ).toMatchObject({ exitCode: null });
  });
});

describe("tile letters", () => {
  it.each([
    ["ferro", "F"],
    ["my-app", "MA"],
    ["myApp", "MA"],
    ["one two three", "OT"],
  ])("%s → %s", (name, letters) => {
    expect(tileLetters(name)).toBe(letters);
  });
});
