import { describe, expect, it } from "vite-plus/test";

import { folderNameProblem, parseCloneSource } from "./new-project.ts";

describe("clone sources", () => {
  it.each([
    ["acme/web", "https://github.com/acme/web", "web"],
    ["github.com/acme/web", "https://github.com/acme/web", "web"],
    ["https://github.com/acme/web.git", "https://github.com/acme/web.git", "web"],
    ["https://github.com/acme/web/tree/main/src", "https://github.com/acme/web", "web"],
    ["https://github.com/acme/web/", "https://github.com/acme/web", "web"],
    ["git@github.com:acme/web.git", "git@github.com:acme/web.git", "web"],
    ["https://gitlab.com/acme/tools/cli", "https://gitlab.com/acme/tools/cli", "cli"],
    ["ssh://git@example.com:2222/team/app.git", "ssh://git@example.com:2222/team/app.git", "app"],
  ])("reads %s", (input, url, name) => {
    expect(parseCloneSource(input)).toEqual({ url, name });
  });

  it.each(["", "web", "https://github.com/acme", "ftp://example.com/a/b", "javascript:alert(1)"])(
    "refuses %j",
    (input) => {
      expect(parseCloneSource(input)).toBeUndefined();
    },
  );
});

describe("folder names", () => {
  it("refuses names Finder or git would trip on", () => {
    expect(["my app", "web-2", "Notes"].map(folderNameProblem)).toEqual([false, false, false]);
    expect([".hidden", "a/b", "a:b", " padded"].map(folderNameProblem)).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });
});
