import { createHash, randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { readFileSync, watch, type FSWatcher } from "node:fs";

import type { Logger } from "@ferro/daemon/log";
import { DaemonMessage } from "@ferro/protocol/control";
import { utilityProcess, type UtilityProcess } from "electron";

import type { DaemonConnection } from "../shared/bridge.ts";

const START_TIMEOUT_MS = 10_000;
const STOP_TIMEOUT_MS = 3_000;
const FIRST_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 10_000;
const MAX_ATTEMPTS = 5;
/** A daemon that stays up this long resets the attempt count. */
const HEALTHY_AFTER_MS = 60_000;
const TOKEN_BYTES = 32;
const DEV_RELOAD_DEBOUNCE_MS = 150;

export interface SupervisorOptions {
  daemonPath: string;
  home: string;
  allowedOrigins: string[];
  version: string;
  log: Logger;
  /** Development only: restart the daemon when its bundle is rebuilt. */
  watch?: boolean;
}

/**
 * Runs the daemon in a utility process and keeps it running: restarts on crash with backoff,
 * gives up after five quick failures. Chromium ends a utility process with its parent, so a
 * crashed or killed app can't leave a daemon behind.
 */
export class DaemonSupervisor extends EventEmitter<{ change: [DaemonConnection] }> {
  #options: SupervisorOptions;
  #child: UtilityProcess | undefined;
  #connection: DaemonConnection = { status: "starting" };
  #attempt = 0;
  #startedAt = 0;
  #stopping = false;
  #retryTimer: NodeJS.Timeout | undefined;
  #watcher: FSWatcher | undefined;
  #bundleHash = "";

  constructor(options: SupervisorOptions) {
    super();
    this.#options = options;
  }

  get connection(): DaemonConnection {
    return this.#connection;
  }

  start() {
    this.#stopping = false;
    this.#spawn();
    if (this.#options.watch) this.#watchBundle();
  }

  async stop() {
    this.#stopping = true;
    clearTimeout(this.#retryTimer);
    this.#watcher?.close();
    await this.#stopChild();
  }

  /** The user's Try again after a failure: a fresh run with a fresh attempt count. */
  async restart() {
    if (this.#connection.status !== "failed") return;
    this.#options.log.info("daemon restart requested");
    // Leaving "failed" first turns a second click into a no-op.
    this.#set({ status: "starting" });
    await this.#stopChild();
    this.#stopping = false;
    this.#attempt = 0;
    this.#spawn();
  }

  #set(connection: DaemonConnection) {
    this.#connection = connection;
    this.emit("change", connection);
  }

  #spawn() {
    const { log } = this.#options;
    const token = randomBytes(TOKEN_BYTES).toString("base64url");
    const child = utilityProcess.fork(this.#options.daemonPath, [], {
      serviceName: "Ferro Daemon",
      stdio: "pipe",
    });
    this.#child = child;
    this.#startedAt = Date.now();
    child.stdout?.on("data", (chunk: Buffer) => process.stdout.write(chunk));
    child.stderr?.on("data", (chunk: Buffer) => process.stderr.write(chunk));

    const startTimer = setTimeout(() => {
      log.error("daemon did not start in time");
      child.kill();
    }, START_TIMEOUT_MS);

    child.on("message", (raw: unknown) => {
      const message = DaemonMessage.safeParse(raw);
      if (!message.success) return;
      clearTimeout(startTimer);
      if (message.data.type === "listening") {
        const url = `ws://127.0.0.1:${message.data.port}/rpc`;
        log.info("daemon ready", { pid: child.pid, url });
        this.#set({ status: "ready", url, token });
      } else {
        log.error("daemon failed", { reason: message.data.reason, detail: message.data.message });
        if (message.data.reason === "locked") {
          this.#stopping = true;
          this.#set({ status: "failed", reason: "locked" });
        }
      }
    });

    child.once("exit", (code: number) => {
      clearTimeout(startTimer);
      if (this.#child === child) this.#child = undefined;
      if (this.#stopping) return;
      log.warn("daemon exited", { code });
      this.#scheduleRestart();
    });

    child.postMessage({
      type: "start",
      token,
      home: this.#options.home,
      allowedOrigins: this.#options.allowedOrigins,
      version: this.#options.version,
    });
  }

  #scheduleRestart() {
    if (Date.now() - this.#startedAt > HEALTHY_AFTER_MS) this.#attempt = 0;
    this.#attempt += 1;
    if (this.#attempt > MAX_ATTEMPTS) {
      this.#set({ status: "failed", reason: "keeps_stopping" });
      return;
    }
    const delay = Math.min(FIRST_BACKOFF_MS * 2 ** (this.#attempt - 1), MAX_BACKOFF_MS);
    this.#set({ status: "restarting", attempt: this.#attempt });
    this.#retryTimer = setTimeout(() => this.#spawn(), delay);
  }

  async #stopChild() {
    const child = this.#child;
    if (!child) return;
    const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
    child.postMessage({ type: "shutdown" });
    const timer = setTimeout(() => child.kill(), STOP_TIMEOUT_MS);
    await exited;
    clearTimeout(timer);
  }

  #hashBundle() {
    try {
      return createHash("sha256").update(readFileSync(this.#options.daemonPath)).digest("hex");
    } catch {
      return "";
    }
  }

  /** The watcher also fires on rewrites with the same bytes, such as the first watch build. */
  #watchBundle() {
    this.#bundleHash = this.#hashBundle();
    let debounce: NodeJS.Timeout | undefined;
    this.#watcher = watch(this.#options.daemonPath, () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        const hash = this.#hashBundle();
        if (!hash || hash === this.#bundleHash) return;
        this.#bundleHash = hash;
        void this.#reload();
      }, DEV_RELOAD_DEBOUNCE_MS);
    });
  }

  async #reload() {
    this.#options.log.info("daemon bundle changed, restarting");
    this.#stopping = true;
    this.#set({ status: "restarting", attempt: 1 });
    await this.#stopChild();
    this.#stopping = false;
    this.#attempt = 0;
    this.#spawn();
  }
}
