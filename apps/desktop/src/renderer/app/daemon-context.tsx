import { createContext, use, useSyncExternalStore, type ReactNode } from "react";

import type { ClientStatus, DaemonClient } from "../lib/daemon-client.ts";

const DaemonContext = createContext<DaemonClient | undefined>(undefined);

export function DaemonProvider({
  client,
  children,
}: {
  client: DaemonClient;
  children: ReactNode;
}) {
  return <DaemonContext value={client}>{children}</DaemonContext>;
}

export function useDaemon(): DaemonClient {
  const client = use(DaemonContext);
  if (!client) throw new Error("useDaemon needs a DaemonProvider");
  return client;
}

export function useDaemonStatus(): ClientStatus {
  const client = useDaemon();
  return useSyncExternalStore(
    (listener) => client.onStatus(listener),
    () => client.status,
  );
}
