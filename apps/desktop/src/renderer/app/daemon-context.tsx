import { createContext, use, useState, useSyncExternalStore, type ReactNode } from "react";

import type { ClientStatus, DaemonClient } from "../lib/daemon-client.ts";
import type { DaemonState, DaemonStore } from "../lib/daemon-store.ts";

interface DaemonContextValue {
  client: DaemonClient;
  store: DaemonStore;
}

const DaemonContext = createContext<DaemonContextValue | undefined>(undefined);

/** The store lives as long as its client, outside React, so no remount can close it. */
export function DaemonProvider({
  client,
  store,
  children,
}: {
  client: DaemonClient;
  store: DaemonStore;
  children: ReactNode;
}) {
  const [value] = useState(() => ({ client, store }));
  return <DaemonContext value={value}>{children}</DaemonContext>;
}

const useDaemonContext = (): DaemonContextValue => {
  const value = use(DaemonContext);
  if (!value) throw new Error("daemon hooks need a DaemonProvider");
  return value;
};

export const useDaemon = (): DaemonClient => useDaemonContext().client;

export const useDaemonStore = (): DaemonStore => useDaemonContext().store;

export function useDaemonStatus(): ClientStatus {
  const client = useDaemon();
  return useSyncExternalStore(
    (listener) => client.onStatus(listener),
    () => client.status,
  );
}

export function useDaemonState(): DaemonState {
  const store = useDaemonStore();
  return useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => store.state,
  );
}
