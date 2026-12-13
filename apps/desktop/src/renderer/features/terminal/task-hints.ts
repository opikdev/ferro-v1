import { plainText } from "./plain-text.ts";

const URL_PATTERN = /https:\/\/[^\s"'<>]+/g;
/** Device codes as the agents print them: XXXX-XXXX or XXXX-XXXXX, after the word "code". */
const DEVICE_CODE = /code[^A-Z0-9]{0,40}\b([A-Z0-9]{4}-[A-Z0-9]{4,5})\b/i;
/** A prompt waiting for the code the sign-in page shows. */
const ASKS_FOR_CODE = /(?:paste|enter)[^\n]{0,40}code|authorization code[^\n]{0,20}:/i;
/** Only the end of the output counts as "waiting": an answered prompt scrolls up. */
const PROMPT_WINDOW = 300;
/** A yes/no question on the last line, still waiting for its answer. */
const YES_NO = /([^\n]{3,200}?)\s*[[(](?:y\/n|y\/N|Y\/n|yes\/no)[\])]\s*:?\s*$/;

export interface TaskHints {
  /** The page to sign in on. */
  url?: string;
  /** A code to type on that page. */
  code?: string;
  /** The command waits for a code from the page. */
  wantsCode: boolean;
  /** A yes/no question the command is waiting on, such as an installer's. */
  question?: string;
}

/** What a running task wants from the user, read from what its terminal printed. */
export function taskHints(output: string): TaskHints {
  const text = plainText(output);
  const question = YES_NO.exec(text.slice(-PROMPT_WINDOW))?.[1]?.trim();
  const url = [...text.matchAll(URL_PATTERN)].at(-1)?.[0].replace(/[.,)]+$/, "");
  const code = DEVICE_CODE.exec(text)?.[1];
  return {
    ...(url ? { url } : {}),
    ...(code ? { code: code.toUpperCase() } : {}),
    wantsCode: ASKS_FOR_CODE.test(text.slice(-PROMPT_WINDOW)),
    ...(question ? { question } : {}),
  };
}
