import { z } from "zod";

import { run, shellQuote } from "../process/run.ts";
import { askAppServer } from "./codex-app-server.ts";
import {
  capitalise,
  fetchJson,
  outputOf,
  SIGN_IN_TIMEOUT_MS,
  type AgentDriver,
  type SignIn,
  type SignInCheck,
} from "./driver.ts";

const ACCOUNT_TIMEOUT_MS = 5_000;
const LATEST_URL = "https://registry.npmjs.org/@openai/codex/latest";
// The installer ends by asking to start Codex, which would hold the task open forever.
const INSTALL = "curl -fsSL https://chatgpt.com/codex/install.sh | CODEX_NON_INTERACTIVE=1 sh";

const Account = z.looseObject({
  account: z
    .looseObject({
      type: z.string(),
      email: z.string().optional(),
      planType: z.string().optional(),
    })
    .nullable(),
});

const Latest = z.looseObject({ version: z.string() });

/** Who Codex is signed in as; a slow or failed answer still leaves it signed in. */
async function account(path: string, env: Record<string, string>): Promise<SignIn> {
  try {
    const result = Account.parse(
      await askAppServer(
        path,
        "account/read",
        { refreshToken: false },
        {
          env,
          timeoutMs: ACCOUNT_TIMEOUT_MS,
        },
      ),
    );
    const found = result.account;
    if (found?.type === "apiKey") return { state: "yes", apiKey: true };
    if (found?.type === "amazonBedrock") return { state: "yes", apiKey: false, plan: "Bedrock" };
    return {
      state: "yes",
      apiKey: false,
      ...(found?.email ? { account: found.email } : {}),
      ...(found?.planType ? { plan: capitalise(found.planType) } : {}),
    };
  } catch {
    return { state: "yes", apiKey: false };
  }
}

async function checkSignIn(path: string, env: Record<string, string>): Promise<SignInCheck> {
  const result = await run(path, ["login", "status"], { env, timeoutMs: SIGN_IN_TIMEOUT_MS });
  // It prints to stderr and exits non-zero when signed out; the wording changes between releases.
  const output = outputOf(result);
  if (result.exitCode === 0) return { signIn: await account(path, env), output };
  if (result.exitCode !== null && output.toLowerCase().includes("not logged in")) {
    return { signIn: { state: "no" }, output };
  }
  const detail = result.timedOut ? "It didn't answer in time." : (result.error ?? output);
  return { signIn: { state: "unknown", detail }, output };
}

export const codex: AgentDriver = {
  id: "codex",
  binary: "codex",
  checkSignIn: (path, { env }) => checkSignIn(path, env),
  installCommand: INSTALL,
  signInCommand: (path) => `${shellQuote(path)} login`,
  updateCommand: ({ kind }) => {
    if (kind === "homebrew") return "brew upgrade --cask codex";
    if (kind === "npm") return "npm install -g @openai/codex@latest";
    return INSTALL;
  },
  latestVersion: async () => (await fetchJson(LATEST_URL, Latest))?.version,
};
