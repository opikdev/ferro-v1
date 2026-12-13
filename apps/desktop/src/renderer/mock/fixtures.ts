import { Health } from "@ferro/protocol/health";

const MOCK_STARTED_AT = "2026-12-13T09:00:00.000Z";

/** Parsed, not just typed: a fixture that drifts from the protocol fails at load and in tests. */
export const mockHealth = (overrides: Partial<Health> = {}): Health =>
  Health.parse({
    instanceId: "00000000-0000-4000-8000-000000000001",
    daemonVersion: "0.1.0-mock",
    pid: 4242,
    startedAt: MOCK_STARTED_AT,
    uptimeMs: 0,
    terminals: "ready",
    ...overrides,
  });
