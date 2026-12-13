import { describe, expect, it } from "vite-plus/test";

import { taskHints } from "./task-hints.ts";

describe("task hints", () => {
  it("finds the sign-in page through colour codes", () => {
    const output =
      "Opening browser…\r\n\u001B[2mIf it didn't open, visit:\u001B[0m \u001B[4mhttps://claude.ai/oauth/authorize?code=true&state=x7\u001B[24m\r\n";
    expect(taskHints(output)).toEqual({
      url: "https://claude.ai/oauth/authorize?code=true&state=x7",
      wantsCode: false,
    });
  });

  it("pulls out a device code", () => {
    const output =
      "Go to https://auth.openai.com/codex/device.\r\nThen enter this one-time code: ABCD-12345\r\n";
    expect(taskHints(output)).toMatchObject({
      url: "https://auth.openai.com/codex/device",
      code: "ABCD-12345",
    });
  });

  it("notices a prompt for the code from the page, until it scrolls away", () => {
    const asking =
      "Visit https://accounts.google.com/o/oauth2/auth?x=1\r\nPaste the authorization code here: ";
    expect(taskHints(asking).wantsCode).toBe(true);
    expect(taskHints(`${asking}4/0Ab\r\n${"Signed in.\r\n".repeat(40)}`).wantsCode).toBe(false);
  });

  it("notices a yes/no question waiting on the last line", () => {
    const asking = "Installed Codex 0.178.0\r\n\u001B[1mStart Codex now?\u001B[0m [y/N] ";
    expect(taskHints(asking).question).toBe("Start Codex now?");
    expect(taskHints(`${asking}n\r\nDone.\r\n`).question).toBeUndefined();
  });
});
