import "@xterm/xterm/css/xterm.css";
import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal } from "@xterm/xterm";
import { cn } from "cn";
import { useEffect, useRef } from "react";

import type { TerminalSession } from "./terminal-session.ts";
import { terminalTheme } from "./terminal-theme.ts";

const FONT_SIZE = 12;
const LINE_HEIGHT = 1.25;
const SCROLLBACK_LINES = 5_000;

interface TerminalViewProps {
  session: TerminalSession;
  /** Screen readers hear what the terminal is for. */
  label: string;
  className?: string;
}

/** A live view of a daemon terminal: output, typing, resizing, copying and links. */
export function TerminalView({ session, label, className }: TerminalViewProps) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const terminal = new Terminal({
      allowProposedApi: true,
      cursorBlink: true,
      fontFamily: getComputedStyle(element).getPropertyValue("--font-mono"),
      fontSize: FONT_SIZE,
      lineHeight: LINE_HEIGHT,
      scrollback: SCROLLBACK_LINES,
      screenReaderMode: true,
      theme: terminalTheme(element),
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.loadAddon(new Unicode11Addon());
    terminal.unicode.activeVersion = "11";
    // window.open goes to main, which opens web links in the browser and nothing else.
    terminal.loadAddon(new WebLinksAddon((_event, url) => window.open(url)));
    terminal.open(element);
    terminal.textarea?.setAttribute("aria-label", label);

    const resize = () => {
      if (element.clientWidth === 0) return;
      fit.fit();
      session.resize(terminal.cols, terminal.rows);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);

    // A theme switch toggles the class on <html>; the terminal follows it.
    const themes = new MutationObserver(() => {
      terminal.options.theme = terminalTheme(element);
    });
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    terminal.write(session.state.output);
    const stopChunks = session.onChunk((data) => terminal.write(data));
    const typing = terminal.onData((data) => session.input(data));

    return () => {
      typing.dispose();
      stopChunks();
      themes.disconnect();
      observer.disconnect();
      terminal.dispose();
    };
  }, [session, label]);

  return <div ref={container} className={cn("min-h-0 bg-card p-3", className)} />;
}
