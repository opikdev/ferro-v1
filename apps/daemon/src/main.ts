import { randomUUID } from "node:crypto";
import { join } from "node:path";

import { ParentMessage, type StartDaemon } from "@ferro/protocol/control";
import type { DaemonEvent } from "@ferro/protocol/events";
import type { Health } from "@ferro/protocol/health";
import { DaemonInstanceId } from "@ferro/protocol/ids";

import { loadEnvironment } from "./env/environment.ts";
import { probeTerminals } from "./env/terminals.ts";
import { createRouter } from "./handlers.ts";
import { createLogger, stderrSink, type LogSink } from "./log.ts";
import { connectParent } from "./parent.ts";
import { EventLog } from "./server/event-log.ts";
import { startServer, type RpcServer } from "./server/server.ts";
import { createServices, type Services } from "./services.ts";
import { createFileSink } from "./state/file-sink.ts";
import { prepareHome } from "./state/home.ts";
import { acquireStateLock } from "./state/lock.ts";

const SHUTDOWN_DEADLINE_MS = 2_000;
const EXIT_FAILED = 1;
const EXIT_NO_PARENT = 2;
const EXIT_LOCKED = 3;

const sinks: LogSink[] = [stderrSink];
const log = createLogger((line) => sinks.forEach((sink) => sink(line)), {
  process: "daemon",
  pid: process.pid,
});
const parent = connectParent();
if (!parent) {
  log.error("the daemon must be started by Ferro");
  process.exit(EXIT_NO_PARENT);
}

let server: RpcServer | undefined;
let services: Services | undefined;
let stopping = false;

async function start(options: StartDaemon) {
  const home = await prepareHome(options.home);
  sinks.push(createFileSink(join(home.logs, "daemon.log")));
  const lock = await acquireStateLock(home.lock);
  if (!lock) {
    log.error("another daemon owns this state folder", { home: home.root });
    parent?.send({ type: "fatal", reason: "locked", message: home.root });
    process.exit(EXIT_LOCKED);
  }

  const instanceId = DaemonInstanceId.parse(randomUUID());
  const startedAt = new Date();
  let terminals: Health["terminals"] = "checking";
  const health = (): Health => ({
    instanceId,
    daemonVersion: options.version,
    pid: process.pid,
    startedAt: startedAt.toISOString(),
    uptimeMs: Date.now() - startedAt.getTime(),
    terminals,
  });
  // The login shell is slow; everything that needs its PATH waits on this, the first paint doesn't.
  const environment = loadEnvironment(process.env, log);
  const events = new EventLog();
  const publish = (event: DaemonEvent) => server?.publish(event);
  services = createServices({
    database: join(home.root, "ferro.db"),
    environment,
    ferroHome: home.root,
    health,
    publish,
    log,
  });
  server = await startServer({
    token: options.token,
    allowedOrigins: options.allowedOrigins,
    instanceId,
    router: createRouter(services),
    events,
    health,
    log,
  });
  parent?.send({ type: "listening", port: server.port });
  log.info("started", { home: home.root, version: options.version });

  void services.agents.check();
  const { env } = await environment;
  terminals = (await probeTerminals(env).catch((error: unknown) => {
    log.error("terminal probe failed", { error });
    return false;
  }))
    ? "ready"
    : "failed";
  log.info("terminals checked", { terminals });
  server.publish({ type: "daemon.health", health: health() });
}

async function stop(reason: string) {
  if (stopping) return;
  stopping = true;
  log.info("stopping", { reason });
  setTimeout(() => process.exit(EXIT_FAILED), SHUTDOWN_DEADLINE_MS).unref();
  server?.publish({ type: "daemon.stopping", reason: "shutdown" });
  await server?.close();
  await services?.close();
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
      process.exit(EXIT_FAILED);
    });
  }
});
parent.onDisconnect(() => void stop("parent disconnected"));
process.on("SIGTERM", () => void stop("SIGTERM"));
process.on("SIGINT", () => void stop("SIGINT"));
