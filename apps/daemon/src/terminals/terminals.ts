import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";

import { TerminalId } from "@ferro/protocol/ids";
import type { TerminalSize, TerminalSnapshot } from "@ferro/protocol/terminals";
import type * as NodePty from "node-pty";

import type { Env } from "../env/login-shell.ts";

/** Enough scrollback for an installer's whole run. */
const SCROLLBACK_CHARS = 1024 * 1024;
/** Output is sent in batches, so a chatty installer doesn't flood the event log. */
const FLUSH_MS = 16;
/** Finished terminals kept for a late look at their output; older ones are dropped. */
const KEEP_FINISHED = 20;
const DEFAULT_SIZE: TerminalSize = { cols: 100, rows: 24 };
/** How long a stopped command gets to end on a hang-up before it is killed outright. */
const STOP_GRACE_MS = 2_000;
const FALLBACK_SHELL = "/bin/zsh";

interface Terminal {
  pty: NodePty.IPty;
  output: string;
  pending: string;
  flushTimer: ReturnType<typeof setTimeout> | undefined;
  exitCode: number | null;
  running: boolean;
  killTimer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * A signal to the command and everything it started: the pty makes it a session leader, so its
 * process group carries its pid. A group already gone needs nothing.
 */
function signalGroup(pid: number, signal: NodeJS.Signals) {
  try {
    process.kill(-pid, signal);
  } catch {
    try {
      process.kill(pid, signal);
    } catch {
      // Already exited.
    }
  }
}

export interface StartTerminal {
  command: string;
  env: Env;
  cwd: string;
  size?: TerminalSize;
}

type TerminalEvents = {
  output: [TerminalId, string];
  exit: [TerminalId, number | null];
};

/** Commands the user started, such as an agent's installer, each in its own pty. */
export class Terminals extends EventEmitter<TerminalEvents> {
  #terminals = new Map<TerminalId, Terminal>();
  #pty: typeof NodePty | undefined;
  #stopGraceMs: number;

  constructor({ stopGraceMs = STOP_GRACE_MS }: { stopGraceMs?: number } = {}) {
    super();
    this.#stopGraceMs = stopGraceMs;
  }

  async start({ command, env, cwd, size = DEFAULT_SIZE }: StartTerminal): Promise<TerminalId> {
    this.#pty ??= await import("node-pty");
    const id = TerminalId.parse(randomUUID());
    const pty = this.#pty.spawn(env["SHELL"] ?? FALLBACK_SHELL, ["-c", command], {
      name: "xterm-256color",
      cols: size.cols,
      rows: size.rows,
      cwd,
      env: { ...env, TERM: "xterm-256color" },
    });
    const terminal: Terminal = {
      pty,
      output: "",
      pending: "",
      flushTimer: undefined,
      exitCode: null,
      running: true,
      killTimer: undefined,
    };
    this.#terminals.set(id, terminal);
    pty.onData((data) => {
      terminal.output = (terminal.output + data).slice(-SCROLLBACK_CHARS);
      terminal.pending += data;
      terminal.flushTimer ??= setTimeout(() => this.#flush(id, terminal), FLUSH_MS);
    });
    pty.onExit(({ exitCode }) => {
      this.#flush(id, terminal);
      clearTimeout(terminal.killTimer);
      terminal.running = false;
      terminal.exitCode = exitCode;
      this.emit("exit", id, exitCode);
      this.#prune();
    });
    return id;
  }

  read(id: TerminalId): TerminalSnapshot | undefined {
    const terminal = this.#terminals.get(id);
    if (!terminal) return undefined;
    return { id, output: terminal.output, exitCode: terminal.exitCode, running: terminal.running };
  }

  input(id: TerminalId, data: string) {
    const terminal = this.#terminals.get(id);
    if (terminal?.running) terminal.pty.write(data);
  }

  resize(id: TerminalId, size: TerminalSize) {
    const terminal = this.#terminals.get(id);
    if (terminal?.running) terminal.pty.resize(size.cols, size.rows);
  }

  stop(id: TerminalId) {
    const terminal = this.#terminals.get(id);
    if (terminal) this.#end(terminal);
  }

  /** Waits for every running command to end, after asking each to stop. */
  async close() {
    const running = [...this.#terminals.entries()].filter(([, terminal]) => terminal.running);
    await Promise.all(
      running.map(
        ([id, terminal]) =>
          new Promise<void>((resolve) => {
            const onExit = (exited: TerminalId) => {
              if (exited !== id) return;
              this.off("exit", onExit);
              resolve();
            };
            this.on("exit", onExit);
            this.#end(terminal);
          }),
      ),
    );
  }

  /** Asks politely, then insists: some sign-ins ignore a hang-up and would never end. */
  #end(terminal: Terminal) {
    if (!terminal.running) return;
    signalGroup(terminal.pty.pid, "SIGHUP");
    terminal.killTimer ??= setTimeout(() => {
      if (terminal.running) signalGroup(terminal.pty.pid, "SIGKILL");
    }, this.#stopGraceMs);
  }

  #flush(id: TerminalId, terminal: Terminal) {
    clearTimeout(terminal.flushTimer);
    terminal.flushTimer = undefined;
    if (!terminal.pending) return;
    const data = terminal.pending;
    terminal.pending = "";
    this.emit("output", id, data);
  }

  #prune() {
    const finished = [...this.#terminals.entries()].filter(([, terminal]) => !terminal.running);
    for (const [id] of finished.slice(0, Math.max(0, finished.length - KEEP_FINISHED))) {
      this.#terminals.delete(id);
    }
  }
}
