import { useEffect, useEffectEvent } from "react";

import { bridge } from "@/lib/bridge.ts";

/** The app menu's Settings… in Electron; outside it there is no menu, so ⌘, is caught here. */
export function useOpenSettings(open: () => void) {
  const onOpen = useEffectEvent(open);
  useEffect(() => {
    const ferro = bridge();
    if (ferro) return ferro.app.onOpenSettings(() => onOpen());
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey && event.key === ",") {
        event.preventDefault();
        onOpen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
