/** Colour, cursor and title sequences, which sit between the words a CLI prints. */
// oxlint-disable no-control-regex -- matching escape sequences is the point
const ESCAPES =
  /\u001B\[[0-9;?]*[ -/]*[@-~]|\u001B\][^\u0007\u001B]*(?:\u0007|\u001B\\)|\u001B[()][0-9A-Z]/g;
// oxlint-enable no-control-regex

/** What a terminal printed, as words. */
export const plainText = (output: string) => output.replace(ESCAPES, "");
