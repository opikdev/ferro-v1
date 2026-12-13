import { afterEach, expect } from "vite-plus/test";

/** Handles a finished test must not leave behind: servers, sockets, child processes, watchers. */
const LEAKABLE = new Set([
  "TCPServerWrap",
  "TCPSocketWrap",
  "ProcessWrap",
  "FSEventWrap",
  "StatWatcher",
]);
/** Closing is asynchronous, so a handle gets this long to go away before it counts as leaked. */
const SETTLE_MS = 1_000;
const POLL_MS = 20;

const leaked = () => process.getActiveResourcesInfo().filter((type) => LEAKABLE.has(type));

const settle = async (deadline: number): Promise<string[]> => {
  const open = leaked();
  if (open.length === 0 || Date.now() > deadline) return open;
  await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  return settle(deadline);
};

afterEach(async () => {
  expect(await settle(Date.now() + SETTLE_MS), "handles left open by this test").toEqual([]);
});
