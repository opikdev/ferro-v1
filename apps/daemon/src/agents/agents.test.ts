import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Agent } from "@ferro/protocol/agents";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import type { Services } from "../services.ts";
import { fakeProgram } from "../testing/fake-program.ts";
import { testServices } from "../testing/services.ts";

const health = () => {
  throw new Error("unused");
};

let home: string;
let bin: string;
let services: Services | undefined;
beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), "ferro-agents-")));
  bin = join(home, "bin");
});
afterEach(async () => {
  await services?.close();
  services = undefined;
  rmSync(home, { recursive: true, force: true });
});

const start = () => {
  services = testServices({
    health,
    home,
    env: { PATH: `${bin}:/usr/bin:/bin`, HOME: home, SHELL: "/bin/sh" },
    security: fakeProgram(join(home, "tools"), "security", "exit 44"),
    latestVersion: async (id) => (id === "claude" ? "2.1.400" : undefined),
  });
  return services;
};

const byId = (agents: Agent[], id: Agent["id"]) => agents.find((agent) => agent.id === id);

describe("agent service", () => {
  it("reports each agent's version, sign-in and where it lives", async () => {
    fakeProgram(
      bin,
      "claude",
      `case "$1" in
  --version) echo "2.1.300 (Claude Code)";;
  auth) echo '{"loggedIn":true,"authMethod":"claude.ai","email":"me@example.com"}';;
esac`,
    );
    fakeProgram(bin, "codex", 'echo "codex-cli 0.1.0"');
    const { agents } = start();
    const published: Agent[] = [];
    agents.on("changed", (agent) => published.push(agent));

    await agents.check();
    const list = agents.list();
    expect(byId(list, "claude")).toMatchObject({
      status: { status: "ready", version: "2.1.300", account: "me@example.com", apiKey: false },
      copy: { path: join(bin, "claude"), kind: "other" },
      outsideShellPath: false,
    });
    expect(byId(list, "codex")?.status).toEqual({
      status: "tooOld",
      version: "0.1.0",
      minimum: "0.146.0",
    });
    expect(byId(list, "antigravity")?.status).toEqual({ status: "notInstalled" });
    expect(
      published.some((agent) => agent.id === "claude" && agent.latestVersion === "2.1.400"),
    ).toBe(true);
  });

  it("runs a sign-in in a terminal, then checks again when it ends", async () => {
    const marker = join(home, "signed-in");
    fakeProgram(
      bin,
      "claude",
      `case "$1 $2" in
  "--version ") echo "2.1.300 (Claude Code)";;
  "auth status") if [ -f ${marker} ]; then echo '{"loggedIn":true}'; else echo '{"loggedIn":false}'; exit 1; fi;;
  "auth login") touch ${marker}; echo "Signed in";;
esac`,
    );
    const { agents } = start();
    await agents.check("claude");
    expect(byId(agents.list(), "claude")?.status).toEqual({
      status: "signedOut",
      version: "2.1.300",
    });

    const ready = new Promise<void>((resolve) => {
      agents.on("changed", (agent) => {
        if (agent.id === "claude" && agent.status.status === "ready") resolve();
      });
    });
    const terminalId = await agents.run("claude", "signIn");
    expect(byId(agents.list(), "claude")?.task).toEqual({
      action: "signIn",
      terminalId,
      command: `${join(bin, "claude")} auth login`,
      state: "running",
    });
    await ready;
    expect(byId(agents.list(), "claude")?.task?.state).toBe("succeeded");
  });

  it("uses a custom path, and says when nothing is there", async () => {
    const { agents } = start();
    const agent = await agents.setPath("claude", join(home, "nowhere", "claude"));
    expect(agent).toMatchObject({
      status: { status: "notInstalled" },
      customPath: join(home, "nowhere", "claude"),
      lastCheck: "No program at this path.",
    });
  });
});
