import { describe, expect, it } from "vite-plus/test";

import { createLogger } from "../log.ts";
import { resolveLoginShellEnv } from "./login-shell.ts";

const log = createLogger(() => {});
const base = { PATH: "/usr/bin:/bin", HOME: "/tmp", FERRO_PROBE: "kept" };

describe("login shell env", () => {
  it("returns what the login shell exports, values with newlines included", async () => {
    const env = await resolveLoginShellEnv({ ...base, SHELL: "/bin/sh", MULTI: "one\ntwo" }, log);
    expect(env["FERRO_PROBE"]).toBe("kept");
    expect(env["MULTI"]).toBe("one\ntwo");
  });

  it("falls back to its own env when the shell can't run", async () => {
    const env = await resolveLoginShellEnv({ ...base, SHELL: "/nonexistent/shell" }, log);
    expect(env).toEqual({ ...base, SHELL: "/nonexistent/shell" });
  });
});
