import { describe, expect, it } from "vite-plus/test";

import { HEARTBEAT_INTERVAL_MS } from "./events.ts";
import { ProjectId, ThreadId } from "./ids.ts";
import { METHODS } from "./methods.ts";
import { PROTOCOL_VERSION } from "./version.ts";
import { ClientMessage, ServerMessage } from "./wire.ts";

const health = {
  instanceId: "7b0f5c1e-8f2a-4d3b-9c6e-1a2b3c4d5e6f",
  daemonVersion: "0.0.0",
  pid: 4242,
  startedAt: "2026-12-13T10:00:00.000Z",
  uptimeMs: 1200,
};

const roundTrip = <T>(schema: { parse: (value: unknown) => T }, value: unknown) =>
  schema.parse(JSON.parse(JSON.stringify(value)));

describe("wire", () => {
  it.each([
    { type: "hello", protocolVersion: PROTOCOL_VERSION, token: "t" },
    { type: "hello", protocolVersion: PROTOCOL_VERSION, token: "t", afterSeq: 12 },
    { type: "request", id: 1, method: "daemon.health", params: {} },
  ])("round-trips client message $type", (message) => {
    expect(roundTrip(ClientMessage, message)).toEqual(message);
  });

  it.each([
    {
      type: "welcome",
      protocolVersion: PROTOCOL_VERSION,
      health,
      lastSeq: 0,
      snapshotRequired: false,
    },
    { type: "response", id: 1, ok: true, result: health },
    { type: "response", id: 2, ok: false, error: { code: "unknown_method", message: "nope" } },
    { type: "event", seq: 1, event: { type: "daemon.heartbeat", at: "2026-12-13T10:00:00.000Z" } },
  ])("round-trips server message $type", (message) => {
    expect(roundTrip(ServerMessage, message)).toEqual(message);
  });

  it("rejects an unknown method and an empty token", () => {
    expect(
      ClientMessage.safeParse({ type: "request", id: 1, method: "x", params: {} }).success,
    ).toBe(false);
    expect(ClientMessage.safeParse({ type: "hello", protocolVersion: 1, token: "" }).success).toBe(
      false,
    );
  });

  it("validates method params and results", () => {
    expect(METHODS["daemon.health"].result.parse(health)).toEqual(health);
    expect(METHODS["daemon.health"].params.safeParse({ extra: 1 }).success).toBe(false);
  });

  it("brands ids without changing their value", () => {
    expect(ProjectId.parse("p1")).toBe("p1");
    expect(ThreadId.safeParse("").success).toBe(false);
  });

  it("keeps the heartbeat well under a typical stall timeout", () => {
    expect(HEARTBEAT_INTERVAL_MS).toBeLessThanOrEqual(15_000);
  });
});
