import { ProjectId } from "@ferro/protocol/ids";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { createDaemonClient, type DaemonClient } from "../lib/daemon-client.ts";
import { createMockDaemon } from "./mock-daemon.ts";

let client: DaemonClient | undefined;
afterEach(() => {
  client?.close();
  vi.useRealTimers();
});

/** Lets the mock's latency pass, then settles the request. */
const call = async <T>(promise: Promise<T>) => {
  await vi.advanceTimersByTimeAsync(10);
  return promise;
};

describe("mock daemon", () => {
  it("serves the real client through the real protocol", async () => {
    vi.useFakeTimers();
    const mock = createMockDaemon({ latencyMs: 10, terminalsReadyAfterMs: 500 });
    client = createDaemonClient(mock.source, mock.open);
    await vi.advanceTimersByTimeAsync(100);
    expect(client.status).toMatchObject({ state: "connected", health: { terminals: "checking" } });

    await vi.advanceTimersByTimeAsync(500);
    const health = client.request("daemon.health", {});
    await vi.advanceTimersByTimeAsync(20);
    await expect(health).resolves.toMatchObject({
      terminals: "ready",
      daemonVersion: "0.1.0-mock",
    });
  });

  it("keeps a connection alive with heartbeats", async () => {
    vi.useFakeTimers();
    const mock = createMockDaemon({ latencyMs: 0 });
    client = createDaemonClient(mock.source, mock.open);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(client.status.state).toBe("connected");
  });

  it("starts as a daemon that gave up and connects after Try again", async () => {
    vi.useFakeTimers();
    const mock = createMockDaemon({ latencyMs: 10, failure: "locked" });
    client = createDaemonClient(mock.source, mock.open);
    await vi.advanceTimersByTimeAsync(0);
    expect(client.status).toEqual({ state: "unavailable", reason: "locked" });

    await client.restart();
    expect(client.status.state).toBe("connecting");
    await vi.advanceTimersByTimeAsync(100);
    expect(client.status.state).toBe("connected");
  });

  it("plays a sign-in that waits for a pasted code, then turns the agent ready", async () => {
    vi.useFakeTimers();
    const mock = createMockDaemon({ latencyMs: 1, lineMs: 10 });
    client = createDaemonClient(mock.source, mock.open);
    await vi.advanceTimersByTimeAsync(10);
    const events: string[] = [];
    client.onEvent(({ event }) => events.push(event.type));

    const run = client.request("agents.run", { agent: "antigravity", action: "signIn" });
    await vi.advanceTimersByTimeAsync(10);
    const { terminalId } = await run;
    await vi.advanceTimersByTimeAsync(200);
    const waiting = client.request("terminal.read", { terminalId });
    await vi.advanceTimersByTimeAsync(10);
    await expect(waiting).resolves.toMatchObject({
      running: true,
      output: expect.stringContaining("code"),
    });

    void client.request("terminal.input", { terminalId, data: "4/0AbC\r" });
    await vi.advanceTimersByTimeAsync(100);
    const agents = client.request("agents.list", {});
    await vi.advanceTimersByTimeAsync(10);
    expect((await agents).find((agent) => agent.id === "antigravity")).toMatchObject({
      status: { status: "ready" },
      task: { state: "succeeded" },
    });
    expect(events).toContain("terminal.exit");
  });

  it("adds, removes and restores a project, refusing unknown ones in words", async () => {
    vi.useFakeTimers();
    const mock = createMockDaemon({ latencyMs: 1 });
    client = createDaemonClient(mock.source, mock.open);
    await vi.advanceTimersByTimeAsync(10);

    const added = await call(client.request("projects.add", { path: "/Users/you/code/ferro" }));
    if (!added.ok) throw new Error("not added");
    await call(client.request("projects.remove", { projectId: added.project.id }));
    expect(await call(client.request("projects.list", {}))).toEqual([]);
    expect(
      await call(client.request("projects.add", { path: "/Users/you/code/ferro" })),
    ).toMatchObject({
      ok: true,
      project: { id: added.project.id },
    });

    const refused = expect(
      client.request("projects.remove", { projectId: ProjectId.parse("nope") }),
    ).rejects.toMatchObject({ code: "not_found", message: "That project isn't in Ferro." });
    await vi.advanceTimersByTimeAsync(10);
    await refused;
  });
});
