import { plainText } from "./plain-text.ts";

/** Causes a person can act on, most specific first: an SSH refusal also says "permission denied". */
const REASONS: readonly [RegExp, string][] = [
  [
    /could not resolve host|network is unreachable|failed to connect|connection timed out|curl: \((?:6|7|28)\)/i,
    "Couldn't reach the internet. Check your connection, then try again.",
  ],
  [
    /repository not found|repository '[^']*' not found|terminal prompts disabled|authentication failed|could not read username/i,
    "This repository is private or doesn't exist. Check the address, or sign in to its site with git first.",
  ],
  [
    /permission denied \(publickey|host key verification failed/i,
    "Your SSH key isn't set up for this site. Try the https address instead.",
  ],
  [/no space left on device/i, "Your disk is full. Free up some space, then try again."],
  [
    /permission denied|eacces|operation not permitted/i,
    "Ferro wasn't allowed to write there. Check the folder's permissions, then try again.",
  ],
];

/** Why a command failed, in plain words, when its output makes that clear. */
export function failureReason(output: string): string | undefined {
  const text = plainText(output);
  return REASONS.find(([pattern]) => pattern.test(text))?.[1];
}

/** What a person can paste to whoever helps them: the command and how it ended. */
export const failureDetails = (command: string, output: string) =>
  `$ ${command}\n${plainText(output).replaceAll("\r\n", "\n").trim()}\n`;
