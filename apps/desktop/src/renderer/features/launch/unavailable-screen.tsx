import { RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";

import type { DaemonFailure } from "../../../shared/bridge.ts";
import { failureCopy } from "./launch-copy.ts";

interface UnavailableScreenProps {
  reason: DaemonFailure;
  onRetry: () => void;
  /** Absent where there is no logs folder to open, such as the mock backend. */
  onShowLogs?: (() => void) | undefined;
}

/** The daemon gave up: say why, and offer the two things that help. */
export function UnavailableScreen({ reason, onRetry, onShowLogs }: UnavailableScreenProps) {
  const copy = failureCopy[reason];
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-10 bg-destructive-tint text-destructive">
          <HugeiconsIcon icon={copy.icon} className="size-5" />
        </EmptyMedia>
        <EmptyTitle className="text-lg">{copy.title}</EmptyTitle>
        <EmptyDescription className="text-sm">{copy.description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center">
        <Button size="lg" onClick={onRetry}>
          <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" />
          Try again
        </Button>
        {onShowLogs && (
          <Button size="lg" variant="outline" onClick={onShowLogs}>
            Show logs
          </Button>
        )}
      </EmptyContent>
    </Empty>
  );
}
