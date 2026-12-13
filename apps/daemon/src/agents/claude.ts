import { z } from "zod";

import { run, shellQuote } from "../process/run.ts";
import {
  asksToSignIn,
  capitalise,
  fetchJson,
  outputOf,
  SIGN_IN_TIMEOUT_MS,
  type AgentDriver,
  type SignInCheck,
} from "./driver.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Close enough to an expiry to tell the user before it bites. */
const SIGN_IN_ENDING_MS = 10 * DAY_MS;
const FIRST_PARTY = "firstParty";
const API_KEY_METHODS = new Set(["api_key", "api_key_helper"]);
const DIST_TAGS_URL = "https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags";

const Status = z.looseObject({
  loggedIn: z.boolean().optional(),
  authMethod: z.string().optional(),
  apiProvider: z.string().optional(),
  email: z.string().optional(),
  subscriptionType: z.string().nullable().optional(),
  loginExpiresAt: z.string().nullable().optional(),
});
type Status = z.infer<typeof Status>;

const DistTags = z.looseObject({ latest: z.string(), stable: z.string().optional() });

const parseStatus = (stdout: string): Status | undefined => {
  try {
    const parsed = Status.safeParse(JSON.parse(stdout));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};

const endingSoon = (expiresAt: string | null | undefined, now: number) => {
  if (!expiresAt) return undefined;
  const time = Date.parse(expiresAt);
  return Number.isFinite(time) && time - now < SIGN_IN_ENDING_MS
    ? new Date(time).toISOString()
    : undefined;
};

const plan = (status: Status) => {
  if (status.apiProvider && status.apiProvider !== FIRST_PARTY)
    return capitalise(status.apiProvider);
  return status.subscriptionType ? capitalise(status.subscriptionType) : undefined;
};

// A check can spend a one-time refresh token, so two at once could sign the user out.
let turn: Promise<unknown> = Promise.resolve();
const oneAtATime = <T>(task: () => Promise<T>): Promise<T> => {
  const next = turn.then(task, task);
  turn = next.catch(() => {});
  return next;
};

async function checkSignIn(path: string, env: Record<string, string>): Promise<SignInCheck> {
  const result = await run(path, ["auth", "status", "--json"], {
    env,
    timeoutMs: SIGN_IN_TIMEOUT_MS,
  });
  const output = outputOf(result);
  if (result.timedOut)
    return { signIn: { state: "unknown", detail: "It didn't answer in time." }, output };
  const status = parseStatus(result.stdout);
  if (status) {
    if (status.loggedIn === false || status.authMethod === "none") {
      return { signIn: { state: "no" }, output };
    }
    const endsAt = endingSoon(status.loginExpiresAt, Date.now());
    const subscription = plan(status);
    return {
      signIn: {
        state: "yes",
        apiKey: API_KEY_METHODS.has(status.authMethod ?? ""),
        ...(status.email ? { account: status.email } : {}),
        ...(subscription ? { plan: subscription } : {}),
        ...(endsAt ? { endsAt } : {}),
      },
      output,
    };
  }
  if (result.exitCode === 1 && asksToSignIn(output)) return { signIn: { state: "no" }, output };
  return {
    signIn: { state: "unknown", detail: result.error ?? "Its answer wasn't readable." },
    output,
  };
}

export const claude: AgentDriver = {
  id: "claude",
  binary: "claude",
  checkSignIn: (path, { env }) => oneAtATime(() => checkSignIn(path, env)),
  installCommand: "curl -fsSL https://claude.ai/install.sh | bash",
  signInCommand: (path) => `${shellQuote(path)} auth login`,
  updateCommand: ({ path, kind }) => {
    if (kind === "homebrew") return "brew upgrade --cask claude-code";
    if (kind === "npm") return "npm install -g @anthropic-ai/claude-code@latest";
    return `${shellQuote(path)} update`;
  },
  // Homebrew's cask follows the stable channel; comparing it with latest would nag for nothing.
  latestVersion: async (kind) => {
    const tags = await fetchJson(DIST_TAGS_URL, DistTags);
    return kind === "homebrew" ? (tags?.stable ?? tags?.latest) : tags?.latest;
  },
};
