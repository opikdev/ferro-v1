import { execFileSync } from "node:child_process";

import { describe, expect, it } from "vite-plus/test";

import { shellQuote } from "./shell-quote.ts";

describe("shell quoting", () => {
  it("passes any text through sh unchanged", () => {
    for (const text of ["plain", "it's", "a b", '$HOME `id` "q"', "x'; rm -rf ~; '"]) {
      expect(execFileSync("/bin/sh", ["-c", `printf %s ${shellQuote(text)}`]).toString()).toBe(
        text,
      );
    }
  });
});
