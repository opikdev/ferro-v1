import { tmpdir } from "node:os";

import type { TerminalId } from "@ferro/protocol/ids";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { Terminals } from "./terminals.ts";

const env = { PATH: "/usr/bin:/bin", SHELL: "/bin/sh" };
let terminals: Terminals;
afterEach(async () => {
  await terminals.close();
});

const exited = (host: Terminals, id: TerminalId) =>
  new Promise<number | null>((resolve) => {
    host.on("exit", (done, code) => {
      if (done === id) resolve(code);
    });
  });

describe("terminals", () => {
  it("runs a command in a pty, streams its output and keeps it for a late reader", async () => {
    terminals = new Terminals();
    const chunks: string[] = [];
    terminals.on("output", (_id, data) => chunks.push(data));
    const id = await terminals.start({ command: "echo hello; exit 4", env, cwd: tmpdir() });
    expect(await exited(terminals, id)).toBe(4);
    expect(chunks.join("")).toContain("hello");
    expect(terminals.read(id)).toMatchObject({ running: false, exitCode: 4 });
    expect(terminals.read(id)?.output).toContain("hello");
  });

  it("takes input, as a sign-in that asks for a code does", async () => {
    terminals = new Terminals();
    const id = await terminals.start({
      command: "read code; echo got:$code",
      env,
      cwd: tmpdir(),
    });
    const done = exited(terminals, id);
    terminals.input(id, "1234\r");
    expect(await done).toBe(0);
    expect(terminals.read(id)?.output).toContain("got:1234");
  });

  it("stops a running command", async () => {
    terminals = new Terminals();
    const id = await terminals.start({ command: "sleep 30", env, cwd: tmpdir() });
    const done = exited(terminals, id);
    terminals.stop(id);
    await done;
    expect(terminals.read(id)?.running).toBe(false);
  });

  it("kills a command that ignores the hang-up, and everything it started", async () => {
    terminals = new Terminals({ stopGraceMs: 200 });
    const id = await terminals.start({
      command: "trap '' HUP TERM INT; sleep 30 & wait",
      env,
      cwd: tmpdir(),
    });
    const done = exited(terminals, id);
    terminals.stop(id);
    await done;
    expect(terminals.read(id)?.running).toBe(false);
  });
});
