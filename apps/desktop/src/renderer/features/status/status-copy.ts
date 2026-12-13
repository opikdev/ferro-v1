import type { Health } from "@ferro/protocol/health";

import type { ClientStatus } from "@/lib/daemon-client.ts";

export const statusLabel = (status: ClientStatus): string => {
  switch (status.state) {
    case "connecting":
      return "Starting";
    case "connected":
      return "Connected";
    case "reconnecting":
      return status.attempt > 1 ? `Reconnecting, try ${status.attempt}` : "Reconnecting";
    case "unavailable":
      return "Unavailable";
  }
};

export const terminalsLabel: Record<Health["terminals"], string> = {
  checking: "Checking",
  ready: "Ready",
  failed: "Failed",
};

const startedFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });

export const formatStarted = (iso: string): string => startedFormat.format(new Date(iso));
