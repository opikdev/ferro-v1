import { describe, expect, it } from "vite-plus/test";

import { failureDetails, failureReason } from "./failure-reason.ts";

describe("failure reasons", () => {
  it.each([
    ["curl: (6) Could not resolve host: claude.ai", /internet/],
    ["fatal: unable to access 'https://x/': Could not resolve host: x", /internet/],
    [
      "remote: Repository not found.\nfatal: repository 'https://github.com/a/b/' not found",
      /private/,
    ],
    [
      "fatal: could not read Username for 'https://github.com': terminal prompts disabled",
      /private/,
    ],
    ["git@github.com: Permission denied (publickey).", /SSH key/],
    ["write error: No space left on device", /disk is full/],
    ["mkdir: /usr/local/bin: Permission denied", /permissions/],
  ])("explains %j", (output, reason) => {
    expect(failureReason(output)).toMatch(reason);
  });

  it("says nothing it can't back up", () => {
    expect(failureReason("error: something odd happened")).toBeUndefined();
  });

  it("copies the command and its plain output", () => {
    expect(failureDetails("git clone x", "\u001B[31mfatal\u001B[0m: nope\r\n")).toBe(
      "$ git clone x\nfatal: nope\n",
    );
  });
});
