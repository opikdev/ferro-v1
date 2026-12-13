import type { TerminalId } from "@ferro/protocol/ids";
import { useEffect, useState, useSyncExternalStore } from "react";

import { useDaemon } from "../../app/daemon-context.tsx";
import {
  openTerminalSession,
  type TerminalSession,
  type TerminalState,
} from "./terminal-session.ts";

/** Opens a daemon terminal for as long as the component shows it. */
export function useTerminalSession(terminalId: TerminalId): [TerminalSession, TerminalState] {
  const client = useDaemon();
  const [session, setSession] = useState(() => openTerminalSession(client, terminalId));
  const [openedFor, setOpenedFor] = useState(terminalId);
  if (openedFor !== terminalId) {
    session.close();
    setOpenedFor(terminalId);
    setSession(openTerminalSession(client, terminalId));
  }
  useEffect(() => () => session.close(), [session]);
  const state = useSyncExternalStore(
    (listener) => session.subscribe(listener),
    () => session.state,
  );
  return [session, state];
}
