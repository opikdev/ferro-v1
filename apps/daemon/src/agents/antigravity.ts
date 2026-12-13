import { access, readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import { run, shellQuote } from "../process/run.ts";
import {
  asksToSignIn,
  fetchJson,
  outputOf,
  type AgentDriver,
  type CheckContext,
  type SignInCheck,
} from "./driver.ts";

/** Listing models needs the network and a valid sign-in, so it gets longer than a local check. */
const MODELS_TIMEOUT_MS = 10_000;
const PRESENCE_TIMEOUT_MS = 3_000;
/** The Keychain items agy signs in with; reading attributes only never prompts. */
const KEYCHAIN_QUERIES = [
  ["-s", "gemini", "-a", "antigravity"],
  ["-l", "Antigravity CLI"],
];
const MANIFEST_URL =
  "https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests";
const CASK_URL = "https://formulae.brew.sh/api/cask/antigravity-cli.json";

const Settings = z.looseObject({ modelProvider: z.string().optional() });
const Versioned = z.looseObject({ version: z.string() });

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

async function usesApiKey({ env, home }: CheckContext) {
  if (!env["GEMINI_API_KEY"]) return false;
  try {
    const raw = await readFile(join(home, ".gemini", "antigravity-cli", "settings.json"), "utf8");
    return Settings.parse(JSON.parse(raw)).modelProvider === "gemini";
  } catch {
    return false;
  }
}

/** Whether a sign-in is stored, without reading its secret, which would raise a Keychain prompt. */
async function hasStoredSignIn({ env, home, security }: CheckContext) {
  if (env["AGY_ADC_AUTH"]) return true;
  if (await exists(join(home, ".gemini", "antigravity-cli", "antigravity-oauth-token")))
    return true;
  const found = await Promise.all(
    KEYCHAIN_QUERIES.map((query) =>
      run(security, ["find-generic-password", ...query], { env, timeoutMs: PRESENCE_TIMEOUT_MS }),
    ),
  );
  return found.some((result) => result.exitCode === 0);
}

async function checkSignIn(path: string, context: CheckContext): Promise<SignInCheck> {
  if (await usesApiKey(context)) return { signIn: { state: "yes", apiKey: true }, output: "" };
  if (!(await hasStoredSignIn(context))) {
    return { signIn: { state: "no" }, output: "No stored sign-in found." };
  }
  // agy has no status command; listing models needs a signed-in account.
  const result = await run(path, ["models"], { env: context.env, timeoutMs: MODELS_TIMEOUT_MS });
  const output = outputOf(result);
  if (result.exitCode === 0) return { signIn: { state: "yes", apiKey: false }, output };
  if (result.exitCode !== null && asksToSignIn(output)) return { signIn: { state: "no" }, output };
  const detail = result.timedOut ? "It didn't answer in time." : (result.error ?? output);
  return { signIn: { state: "unknown", detail }, output };
}

const manifestArch = () => (process.arch === "arm64" ? "darwin_arm64" : "darwin_amd64");

export const antigravity: AgentDriver = {
  id: "antigravity",
  binary: "agy",
  checkSignIn,
  installCommand: "curl -fsSL https://antigravity.google/cli/install.sh | bash",
  signInCommand: (path) => `${shellQuote(path)} acp --login`,
  updateCommand: ({ path, kind }) =>
    kind === "homebrew" ? "brew upgrade --cask antigravity-cli" : `${shellQuote(path)} update`,
  latestVersion: async () =>
    (await fetchJson(`${MANIFEST_URL}/${manifestArch()}.json`, Versioned))?.version ??
    (await fetchJson(CASK_URL, Versioned))?.version,
};
