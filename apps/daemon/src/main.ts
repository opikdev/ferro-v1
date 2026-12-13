import { randomUUID } from "node:crypto";

import { ParentMessage, type StartDaemon } from "@ferro/protocol/control";
import type { Health } from "@ferro/protocol/health";
import { DaemonInstanceId } from "@ferro/protocol/ids";

import { createRouter } from "./handlers.ts";
import { createLogger, stderrSink } from "./log.ts";
import { connectParent } from "./parent.ts";
import { EventLog } from "./server/event-log.ts";
import { startServer, type RpcServer } from "./server/server.ts";

const SHUTDOWN_DEADLINE_MS = 2_000;
const EXIT_NO_PARENT = 2;

const log = createLogger(stderrSink, { process: "daemon", pid: process.pid });
const parent = connectParent();
if (!parent) {
  log.error("the daemon must be started by Ferro");
  process.exit(EXIT_NO_PARENT);
}

let server: RpcServer | undefined;
let stopping = false;

async function start(options: StartDaemon) {
  const instanceId = DaemonInstanceId.parse(randomUUID());
  const startedAt = new Date();
  const health = (): Health => ({
    instanceId,
    daemonVersion: options.version,
    pid: process.pid,
    startedAt: startedAt.toISOString(),
    uptimeMs: Date.now() - startedAt.getTime(),
  });
  server = await startServer({
    token: options.token,
    allowedOrigins: options.allowedOrigins,
    instanceId,
    router: createRouter({ health }),
    events: new EventLog(),
    health,
    log,
  });
  parent?.send({ type: "listening", port: server.port });
}

async function stop(reason: string) {
  if (stopping) return;
  stopping = true;
  log.info("stopping", { reason });
  setTimeout(() => process.exit(1), SHUTDOWN_DEADLINE_MS).unref();
  server?.publish({ type: "daemon.stopping", reason: "shutdown" });
  await server?.close();
  process.exit(0);
}

parent.onMessage((raw) => {
  const message = ParentMessage.safeParse(raw);
  if (!message.success) {
    log.warn("ignored parent message");
  } else if (message.data.type === "shutdown") {
    void stop("parent asked");
  } else if (server) {
    log.warn("already started");
  } else {
    start(message.data).catch((error: unknown) => {
      log.error("start failed", { error });
      parent.send({ type: "fatal", reason: "start_failed", message: String(error) });
      process.exit(1);
    });
  }
});
parent.onDisconnect(() => void stop("parent disconnected"));
process.on("SIGTERM", () => void stop("SIGTERM"));
process.on("SIGINT", () => void stop("SIGINT"));
