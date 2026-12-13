import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { createDaemonClient, type DaemonClient } from "../lib/daemon-client.ts";
import { createMockDaemon } from "./mock-daemon.ts";

let client: DaemonClient | undefined;
afterEach(() => {
  client?.close();
  vi.useRealTimers();
});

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
});
