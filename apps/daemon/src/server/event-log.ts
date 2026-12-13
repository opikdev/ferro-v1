import type { DaemonEvent, SequencedEvent } from "@ferro/protocol/events";

const EVENT_LOG_CAPACITY = 1024;

/** Recent events kept for replay after a reconnect; older gaps need a snapshot instead. */
export class EventLog {
  #events: SequencedEvent[] = [];
  #lastSeq = 0;
  #capacity: number;

  constructor(capacity = EVENT_LOG_CAPACITY) {
    this.#capacity = capacity;
  }

  get lastSeq(): number {
    return this.#lastSeq;
  }

  append(event: DaemonEvent): SequencedEvent {
    this.#lastSeq += 1;
    const entry = { seq: this.#lastSeq, event };
    this.#events.push(entry);
    if (this.#events.length > this.#capacity) this.#events.shift();
    return entry;
  }

  /** Events after `afterSeq`, or undefined when some were already dropped or never existed. */
  since(afterSeq: number): SequencedEvent[] | undefined {
    if (afterSeq > this.#lastSeq) return undefined;
    const oldest = this.#events[0]?.seq ?? this.#lastSeq + 1;
    if (afterSeq + 1 < oldest) return undefined;
    return this.#events.filter((entry) => entry.seq > afterSeq);
  }
}
