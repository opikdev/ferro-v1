import { useEffect, useEffectEvent, useRef } from "react";

import { useDaemon, useDaemonStore } from "./daemon-context.tsx";

/** Coming back to the window rechecks, but not more often than this. */
const RECHECK_AFTER_MS = 15_000;
/** During setup people go to Terminal or a browser and back to see the result, so it's quick. */
export const SETUP_RECHECK_AFTER_MS = 2_000;

/**
 * Returning to the window checks agents again and reloads projects, which notices a folder
 * that moved: the user may have signed in or moved things in another app.
 */
export function useRecheckOnFocus(minimumGapMs = RECHECK_AFTER_MS) {
  const client = useDaemon();
  const store = useDaemonStore();
  // Starts at 0: the first return to the window always checks.
  const last = useRef(0);

  const onFocus = useEffectEvent(() => {
    if (Date.now() - last.current < minimumGapMs) return;
    last.current = Date.now();
    client.request("agents.check", {}).catch(() => {});
    store.reload().catch(() => {});
  });
  useEffect(() => {
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
}
