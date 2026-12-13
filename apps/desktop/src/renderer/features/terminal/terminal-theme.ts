import type { ITheme } from "@xterm/xterm";

const token = (styles: CSSStyleDeclaration, name: string) =>
  styles.getPropertyValue(`--${name}`).trim();

/**
 * The terminal's colours from the theme tokens, so it matches both themes. ANSI colours map to
 * the status tokens with the same meaning: red is destructive, green is progress, and so on.
 */
export function terminalTheme(element: Element): ITheme {
  const styles = getComputedStyle(element);
  const get = (name: string) => token(styles, name);
  return {
    background: get("card"),
    foreground: get("card-foreground"),
    cursor: get("foreground"),
    cursorAccent: get("card"),
    selectionBackground: get("selected"),
    black: get("foreground"),
    red: get("destructive"),
    green: get("progress"),
    yellow: get("attention"),
    blue: get("info"),
    magenta: get("review"),
    cyan: get("info"),
    white: get("muted-foreground"),
    brightBlack: get("faint"),
    brightRed: get("destructive"),
    brightGreen: get("progress"),
    brightYellow: get("attention"),
    brightBlue: get("info"),
    brightMagenta: get("merged"),
    brightCyan: get("info"),
    brightWhite: get("foreground"),
  };
}
