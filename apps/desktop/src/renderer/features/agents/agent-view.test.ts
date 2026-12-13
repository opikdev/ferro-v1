import { AgentTask } from "@ferro/protocol/agents";
import { describe, expect, it } from "vite-plus/test";

import { mockAgent, readyStatus } from "../../mock/fixtures.ts";
import { agentView, briefView } from "./agent-view.ts";

const NOW = Date.parse("2026-12-13T12:00:00Z");

describe("agent rows", () => {
  it.each([
    [mockAgent("claude", { status: "notInstalled" }), "Not installed", "Install", false],
    [
      mockAgent("claude", { status: "tooOld", version: "2.0.9", minimum: "2.1.268" }),
      "2.0.9 · Ferro needs 2.1.268 or newer",
      "Update",
      false,
    ],
    [
      mockAgent("codex", { status: "broken", detail: "x" }),
      "Installed, but it didn't start",
      "Reinstall",
      false,
    ],
    [
      mockAgent("codex", { status: "signedOut", version: "0.177.4" }),
      "Not signed in",
      "Sign in",
      false,
    ],
    [
      mockAgent("codex", { status: "unknown", version: "0.177.4", detail: "timeout" }),
      "Couldn't check sign-in. It may still work.",
      "Retry",
      true,
    ],
    [
      mockAgent("claude", readyStatus("claude", { account: "hi@example.com" })),
      "2.1.346 · hi@example.com",
      undefined,
      true,
    ],
    [
      mockAgent("claude", readyStatus("claude", { apiKey: true })),
      "2.1.346 · Using an API key, billed per use",
      undefined,
      true,
    ],
  ])("shows %#", (agent, line, button, usable) => {
    const view = agentView(agent, NOW);
    expect(view.line).toBe(line);
    expect(view.button?.label).toBe(button);
    expect(view.usable).toBe(usable);
  });

  it("offers a quiet update and warns of a sign-in about to end", () => {
    const agent = mockAgent(
      "claude",
      readyStatus("claude", {
        account: "hi@example.com",
        signInEndsAt: "2026-12-16T09:00:00.000Z",
      }),
      { newerVersion: "2.1.400" },
    );
    expect(agentView(agent, NOW)).toMatchObject({
      line: "2.1.346 · hi@example.com · Sign-in ends in 3 days · Update available",
      button: { kind: "run", action: "update", quiet: true },
      usable: true,
    });
  });

  it("follows a running or failed task over the last check", () => {
    const task = AgentTask.parse({
      action: "install",
      terminalId: "t",
      command: "curl",
      state: "running",
    });
    const installing = mockAgent("codex", { status: "notInstalled" }, { task });
    expect(agentView(installing)).toMatchObject({
      line: "Takes about a minute",
      working: "Installing",
    });
    const signingIn = mockAgent(
      "antigravity",
      { status: "signedOut", version: "1.5.16" },
      { task: { ...task, action: "signIn" } },
    );
    expect(agentView(signingIn)).toMatchObject({
      line: "Sign in on the page, then paste its code",
      button: { kind: "cancel" },
    });

    const failed = mockAgent(
      "codex",
      { status: "notInstalled" },
      { task: { ...task, state: "failed" } },
    );
    expect(agentView(failed)).toMatchObject({
      line: "Couldn't install",
      button: { label: "Try again" },
    });
  });

  it("keeps setup to what to do next", () => {
    const ready = mockAgent(
      "claude",
      readyStatus("claude", { account: "you@example.com", plan: "Max" }),
      { newerVersion: "9.9.9" },
    );
    expect(briefView(ready)).toEqual({
      line: "you@example.com · Max",
      tone: "muted",
      usable: true,
      ready: true,
    });
    const old = mockAgent("codex", { status: "tooOld", version: "0.1.0", minimum: "0.146.0" });
    expect(briefView(old)).toMatchObject({ line: "Needs an update", button: { label: "Update" } });
  });
});
