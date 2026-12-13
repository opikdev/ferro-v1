import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

import { z } from "zod";

import type { Env } from "../env/login-shell.ts";

const CLIENT_INFO = { name: "ferro", title: "Ferro", version: "0" };
const INITIALIZE_ID = 1;
const REQUEST_ID = 2;

const Reply = z.looseObject({
  id: z.number().optional(),
  method: z.string().optional(),
  result: z.unknown().optional(),
  error: z.looseObject({ message: z.string() }).optional(),
});

/**
 * Asks a short-lived `codex app-server` one question. Its messages are JSON lines without the
 * `jsonrpc` field. MCP servers are switched off: a status question must not start the user's tools.
 */
export function askAppServer(
  path: string,
  method: string,
  params: unknown,
  options: { env: Env; timeoutMs: number },
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(path, ["-c", "mcp_servers={}", "app-server"], {
      env: options.env,
      stdio: ["pipe", "pipe", "ignore"],
    });
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      lines.close();
      child.kill();
      settle();
    };
    const timer = setTimeout(
      () => finish(() => reject(new Error("Codex didn't answer in time."))),
      options.timeoutMs,
    );
    const lines = createInterface({ input: child.stdout });
    lines.on("line", (line) => {
      let reply;
      try {
        reply = Reply.safeParse(JSON.parse(line));
      } catch {
        return;
      }
      if (!reply.success || reply.data.id !== REQUEST_ID || reply.data.method) return;
      const { error, result } = reply.data;
      finish(() => (error ? reject(new Error(error.message)) : resolve(result)));
    });
    child.once("error", (error) => finish(() => reject(error)));
    child.once("exit", () => finish(() => reject(new Error("Codex closed before answering."))));
    const send = (message: unknown) => child.stdin.write(`${JSON.stringify(message)}\n`);
    send({ id: INITIALIZE_ID, method: "initialize", params: { clientInfo: CLIENT_INFO } });
    send({ method: "initialized", params: {} });
    send({ id: REQUEST_ID, method, params });
  });
}
