import { Alert02Icon, Cancel01Icon, Link01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { useState } from "react";

import { Button } from "@/components/ui/button.tsx";
import { Progress } from "@/components/ui/progress.tsx";
import { copyText } from "@/lib/clipboard.ts";
import { CARD_ROW, ON_CARD } from "@/lib/surfaces.ts";

import { shortPath } from "./project-copy.ts";
import type { Adding } from "./use-add-project.ts";

type CloneEntry = Extract<Adding, { state: "cloning" | "cloneFailed" }>;

interface CloneRowProps {
  entry: CloneEntry;
  onCancel: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}

/** A repository on its way down: how far it has got, or why it stopped and what to try. */
export function CloneRow({ entry, onCancel, onRetry, onDismiss }: CloneRowProps) {
  return (
    <div className={cn(CARD_ROW, "flex items-start gap-3")}>
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-surface-control text-muted-foreground">
        <HugeiconsIcon icon={Link01Icon} aria-hidden className="size-3.5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{entry.name}</span>
        <span className="truncate text-xs text-muted-foreground" title={entry.path}>
          {shortPath(entry.path)}
        </span>
        {entry.state === "cloning" ? <Cloning entry={entry} /> : <Failed entry={entry} />}
      </div>
      {entry.state === "cloning" ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onCancel}
          aria-label={`Cancel cloning ${entry.name}`}
        >
          Cancel
        </Button>
      ) : (
        <>
          <Button variant="secondary" className={ON_CARD} onClick={onRetry}>
            Try again
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onDismiss}
            aria-label={`Dismiss ${entry.name}`}
          >
            <HugeiconsIcon icon={Cancel01Icon} />
          </Button>
        </>
      )}
    </div>
  );
}

function Cloning({ entry }: { entry: Extract<CloneEntry, { state: "cloning" }> }) {
  const { label, percent } = entry.progress;
  return (
    <div className="flex items-center gap-3 pt-1.5">
      <Progress
        value={percent ?? null}
        aria-label={`Cloning ${entry.name}`}
        className="flex-1 [&_[data-slot=progress-indicator]]:duration-base [&_[data-slot=progress-track]]:bg-surface-control"
      />
      <output className="w-32 shrink-0 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
        {percent === undefined ? `${label}…` : `${label} ${percent}%`}
      </output>
    </div>
  );
}

function Failed({ entry }: { entry: Extract<CloneEntry, { state: "cloneFailed" }> }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1 pt-0.5 text-xs">
      <span role="alert" className="flex items-start gap-1.5 text-attention">
        <HugeiconsIcon icon={Alert02Icon} aria-hidden className="mt-px size-3.5 shrink-0" />
        {entry.reason ?? "Couldn't clone it."}
      </span>
      <Button
        variant="link"
        className="h-auto self-start p-0 text-xs font-normal text-foreground"
        onClick={() => void copyText(entry.details).then(setCopied)}
      >
        {copied ? "Copied" : "Copy details"}
      </Button>
    </div>
  );
}
