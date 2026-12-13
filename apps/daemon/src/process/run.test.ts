import { describe, expect, it } from "vite-plus/test";

import { run, shellQuote } from "./run.ts";

const env = { PATH: "/usr/bin:/bin" };

describe("run", () => {
  it("returns the exit code and both streams", async () => {
    const result = await run("/bin/sh", ["-c", "echo out; echo err >&2; exit 3"], {
      env,
      timeoutMs: 5_000,
    });
    expect(result).toMatchObject({
      exitCode: 3,
      stdout: "out\n",
      stderr: "err\n",
      timedOut: false,
    });
  });

  it("kills a program that runs too long, with what it started", async () => {
    const started = Date.now();
    const result = await run("/bin/sh", ["-c", "sleep 30 & sleep 30"], { env, timeoutMs: 200 });
    expect(result.timedOut).toBe(true);
    expect(result.exitCode).toBeNull();
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it("reports a program that doesn't exist", async () => {
    const result = await run("/nonexistent/program", [], { env, timeoutMs: 1_000 });
    expect(result.exitCode).toBeNull();
    expect(result.error).toContain("ENOENT");
  });

  it("quotes values for the shell only when needed", () => {
    expect(shellQuote("/usr/local/bin/claude")).toBe("/usr/local/bin/claude");
    expect(shellQuote("/Users/me/My Apps/it's")).toBe(`'/Users/me/My Apps/it'\\''s'`);
  });
});
