import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { fakeProgram } from "../testing/fake-program.ts";
import { antigravity } from "./antigravity.ts";
import { claude } from "./claude.ts";
import { codex } from "./codex.ts";
import type { CheckContext } from "./driver.ts";

let root: string;
let context: CheckContext;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ferro-drivers-"));
  const missing = fakeProgram(join(root, "tools"), "security", "exit 44");
  context = { env: { PATH: "/usr/bin:/bin", HOME: root }, home: root, security: missing };
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const bin = (name: string, script: string) => fakeProgram(join(root, "bin"), name, script);

describe("Claude Code sign-in", () => {
  it("reads the account, plan and API-key use from auth status", async () => {
    const path = bin(
      "claude",
      `echo '{"loggedIn":true,"authMethod":"claude.ai","email":"me@example.com","subscriptionType":"max"}'`,
    );
    expect((await claude.checkSignIn(path, context)).signIn).toEqual({
      state: "yes",
      apiKey: false,
      account: "me@example.com",
      plan: "Max",
    });

    const keyed = bin("claude", `echo '{"loggedIn":true,"authMethod":"api_key"}'`);
    expect((await claude.checkSignIn(keyed, context)).signIn).toMatchObject({ apiKey: true });
  });

  it("is signed out only when it says so", async () => {
    const out = bin("claude", `echo '{"loggedIn":false,"authMethod":"none"}'; exit 1`);
    expect((await claude.checkSignIn(out, context)).signIn).toEqual({ state: "no" });

    const garbled = bin("claude", "echo 'something broke' >&2; exit 2");
    expect((await claude.checkSignIn(garbled, context)).signIn.state).toBe("unknown");
  });

  it("warns when the sign-in ends within days", async () => {
    const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const path = bin("claude", `echo '{"loggedIn":true,"loginExpiresAt":"${soon}"}'`);
    expect((await claude.checkSignIn(path, context)).signIn).toMatchObject({ endsAt: soon });
  });

  it("never checks two at once", async () => {
    const log = join(root, "turns.log");
    const path = bin(
      "claude",
      `echo start >> ${log}; sleep 0.2; echo end >> ${log}; echo '{"loggedIn":true}'`,
    );
    await Promise.all([claude.checkSignIn(path, context), claude.checkSignIn(path, context)]);
    expect(readFileSync(log, "utf8").trim().split("\n")).toEqual(["start", "end", "start", "end"]);
  });
});

const appServer = (reply: string) => `
if [ "$1" = "login" ]; then echo "Logged in using ChatGPT" >&2; exit 0; fi
while read -r line; do
  case "$line" in *'"id":2'*) echo '${reply}'; exit 0;; esac
done`;

describe("Codex sign-in", () => {
  it("adds the account and plan from the app-server", async () => {
    const path = bin(
      "codex",
      appServer(
        `{"id":2,"result":{"account":{"type":"chatgpt","email":"me@example.com","planType":"pro"}}}`,
      ),
    );
    expect((await codex.checkSignIn(path, context)).signIn).toEqual({
      state: "yes",
      apiKey: false,
      account: "me@example.com",
      plan: "Pro",
    });
  });

  it("stays signed in when the app-server can't say who", async () => {
    const path = bin("codex", appServer(`{"id":2,"error":{"message":"unknown method"}}`));
    expect((await codex.checkSignIn(path, context)).signIn).toEqual({
      state: "yes",
      apiKey: false,
    });
  });

  it("is signed out when login status says not logged in", async () => {
    const path = bin("codex", "echo 'Not logged in' >&2; exit 1");
    expect((await codex.checkSignIn(path, context)).signIn).toEqual({ state: "no" });
  });
});

describe("Antigravity CLI sign-in", () => {
  it("is signed out with no stored sign-in, without running agy", async () => {
    const path = bin("agy", `echo ran > ${join(root, "ran")}`);
    expect((await antigravity.checkSignIn(path, context)).signIn).toEqual({ state: "no" });
    expect(() => readFileSync(join(root, "ran"))).toThrow();
  });

  it("confirms a stored sign-in by listing models", async () => {
    const found = fakeProgram(join(root, "tools"), "security", "exit 0");
    const path = bin("agy", "echo gemini-4-argon");
    const result = await antigravity.checkSignIn(path, { ...context, security: found });
    expect(result.signIn).toEqual({ state: "yes", apiKey: false });
  });

  it("reads an expired sign-in from the models error", async () => {
    const found = fakeProgram(join(root, "tools"), "security", "exit 0");
    const path = bin("agy", "echo 'Authentication required. Run agy.' >&2; exit 1");
    const result = await antigravity.checkSignIn(path, { ...context, security: found });
    expect(result.signIn).toEqual({ state: "no" });
  });

  it("counts an API key set up for agy", async () => {
    mkdirSync(join(root, ".gemini", "antigravity-cli"), { recursive: true });
    writeFileSync(
      join(root, ".gemini", "antigravity-cli", "settings.json"),
      JSON.stringify({ modelProvider: "gemini" }),
    );
    const path = bin("agy", "exit 1");
    const keyed = { ...context, env: { ...context.env, GEMINI_API_KEY: "k" } };
    expect((await antigravity.checkSignIn(path, keyed)).signIn).toEqual({
      state: "yes",
      apiKey: true,
    });
  });
});

describe("commands", () => {
  it("updates each install the way it was installed", () => {
    expect(claude.updateCommand({ path: "/x/claude", kind: "homebrew" })).toBe(
      "brew upgrade --cask claude-code",
    );
    expect(claude.updateCommand({ path: "/My Apps/claude", kind: "native" })).toBe(
      "'/My Apps/claude' update",
    );
    expect(antigravity.signInCommand("/u/.local/bin/agy")).toBe("/u/.local/bin/agy acp --login");
  });
});
