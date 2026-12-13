import type { DaemonEvent } from "@ferro/protocol/events";
import { TerminalId } from "@ferro/protocol/ids";

import { MockRefusal, type MockHandlers } from "./mock-handlers.ts";

/** What Cancel leaves as the exit code, as a hang-up does for real. */
const STOPPED_EXIT_CODE = 130;

interface MockTerminal {
  output: string;
  exitCode: number | null;
  /** A prompt waiting for a typed line. */
  waitingForInput?: () => void;
  /** A line typed before the prompt, which a real terminal buffers until it is read. */
  typedAhead?: boolean;
  timers: ReturnType<typeof setTimeout>[];
}

type TerminalHandlers = Pick<
  MockHandlers,
  "terminal.read" | "terminal.input" | "terminal.resize" | "terminal.stop"
>;

/** Fake terminals that print scripted output over time, answer prompts and stop. */
export function createMockTerminals(emit: (event: DaemonEvent) => void, lineMs: number) {
  const terminals = new Map<TerminalId, MockTerminal>();
  const stopListeners = new Set<(terminalId: TerminalId) => void>();
  let nextId = 0;

  const later = (terminalId: TerminalId, run: () => void, ms: number) => {
    const terminal = terminals.get(terminalId);
    terminal?.timers.push(setTimeout(run, ms));
  };
  const write = (terminalId: TerminalId, data: string) => {
    const terminal = terminals.get(terminalId);
    if (!terminal || terminal.exitCode !== null) return;
    terminal.output += data;
    emit({ type: "terminal.output", terminalId, data });
  };
  const exit = (terminalId: TerminalId, exitCode: number) => {
    const terminal = terminals.get(terminalId);
    if (!terminal || terminal.exitCode !== null) return;
    terminal.timers.forEach(clearTimeout);
    terminal.exitCode = exitCode;
    emit({ type: "terminal.exit", terminalId, exitCode });
  };

  const start = () => {
    nextId += 1;
    const terminalId = TerminalId.parse(`terminal-${nextId}`);
    terminals.set(terminalId, { output: "", exitCode: null, timers: [] });
    return terminalId;
  };

  /** Prints each chunk a beat apart, then runs `then`. */
  const play = (terminalId: TerminalId, chunks: readonly string[], then: () => void) => {
    chunks.forEach((chunk, index) =>
      later(terminalId, () => write(terminalId, chunk), index * lineMs),
    );
    later(terminalId, then, chunks.length * lineMs);
  };

  /** Prints a prompt and runs `then` once a line is typed back. */
  const ask = (terminalId: TerminalId, prompt: string, then: () => void) => {
    write(terminalId, prompt);
    const terminal = terminals.get(terminalId);
    if (!terminal) return;
    if (terminal.typedAhead) later(terminalId, then, lineMs);
    else terminal.waitingForInput = then;
  };

  const handlers: TerminalHandlers = {
    "terminal.read": ({ terminalId }) => {
      const terminal = terminals.get(terminalId);
      if (!terminal) throw new MockRefusal("not_found", "That terminal has closed.");
      return {
        id: terminalId,
        output: terminal.output,
        exitCode: terminal.exitCode,
        running: terminal.exitCode === null,
      };
    },
    "terminal.input": ({ terminalId, data }) => {
      const terminal = terminals.get(terminalId);
      write(terminalId, data.replaceAll("\r", "\r\n"));
      if (terminal && data.includes("\r")) {
        const answered = terminal.waitingForInput;
        delete terminal.waitingForInput;
        if (answered) later(terminalId, answered, lineMs);
        else terminal.typedAhead = true;
      }
      return { ok: true };
    },
    "terminal.resize": () => ({ ok: true }),
    "terminal.stop": ({ terminalId }) => {
      if (terminals.get(terminalId)?.exitCode === null) {
        exit(terminalId, STOPPED_EXIT_CODE);
        stopListeners.forEach((listener) => listener(terminalId));
      }
      return { ok: true };
    },
  };

  return {
    start,
    write,
    exit,
    play,
    ask,
    onStop: (listener: (terminalId: TerminalId) => void) => stopListeners.add(listener),
    handlers,
  };
}

export type MockTerminals = ReturnType<typeof createMockTerminals>;
