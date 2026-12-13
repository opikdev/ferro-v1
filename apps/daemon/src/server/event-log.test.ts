import { describe, expect, it } from "vite-plus/test";

import { EventLog } from "./event-log.ts";

const stopping = { type: "daemon.stopping", reason: "shutdown" } as const;

describe("event log", () => {
  it("numbers events from 1 and replays what came after", () => {
    const log = new EventLog();
    log.append(stopping);
    log.append(stopping);
    expect(log.since(0)?.map((entry) => entry.seq)).toEqual([1, 2]);
    expect(log.since(2)).toEqual([]);
  });

  it("can't replay a gap older than its capacity, or a future sequence", () => {
    const log = new EventLog(2);
    for (let index = 0; index < 3; index += 1) log.append(stopping);
    expect(log.since(0)).toBeUndefined();
    expect(log.since(1)?.map((entry) => entry.seq)).toEqual([2, 3]);
    expect(log.since(9)).toBeUndefined();
  });
});
