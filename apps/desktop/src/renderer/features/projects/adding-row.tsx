import { Alert02Icon, Cancel01Icon, Folder01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";

import { Spinner } from "@/components/spinner.tsx";
import { Button } from "@/components/ui/button.tsx";
import { CARD_ROW, ON_CARD } from "@/lib/surfaces.ts";

import { problemCopy, shortPath } from "./project-copy.ts";
import type { Adding } from "./use-add-project.ts";

interface AddingRowProps {
  entry: Exclude<Adding, { state: "added" }>;
  onFix: (fix: "initGit" | "firstCommit" | "trust") => void;
  onInstallGit: () => void;
  onDismiss: () => void;
}

const folderName = (path: string) => path.split("/").at(-1) || path;

/** A folder on its way in: working, or stopped by a problem with the button that fixes it. */
export function AddingRow({ entry, onFix, onInstallGit, onDismiss }: AddingRowProps) {
  const problem = entry.state === "problem" ? problemCopy(entry.inspection) : undefined;
  const fixPath =
    entry.state === "problem" && entry.inspection.kind === "noCommits"
      ? entry.inspection.root
      : entry.path;

  return (
    <div className={cn(CARD_ROW, "flex items-start gap-3")}>
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-surface-control text-muted-foreground">
        <HugeiconsIcon icon={Folder01Icon} aria-hidden className="size-3.5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{folderName(entry.path)}</span>
        <span className="truncate text-xs text-muted-foreground" title={entry.path}>
          {shortPath(fixPath)}
        </span>
        <output className="flex items-center gap-1.5 text-xs">
          {entry.state === "working" && (
            <>
              <Spinner className="size-3 text-muted-foreground" />
              <span className="text-muted-foreground">Adding…</span>
            </>
          )}
          {entry.state === "waitingForGit" && (
            <>
              <Spinner className="size-3 text-muted-foreground" />
              <span className="text-muted-foreground">
                Waiting for the developer tools to install…
              </span>
            </>
          )}
          {problem && (
            <>
              <HugeiconsIcon
                icon={Alert02Icon}
                aria-hidden
                className="size-3.5 shrink-0 text-attention"
              />
              <span className="text-attention">{problem.text}</span>
            </>
          )}
        </output>
      </div>
      {problem?.button && (
        <Button
          variant="secondary"
          className={ON_CARD}
          onClick={() =>
            problem.button?.kind === "fix"
              ? onFix(problem.button.fix)
              : problem.button && onInstallGit()
          }
        >
          {problem.button.label}
        </Button>
      )}
      {entry.state !== "working" && (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onDismiss}
          aria-label={`Dismiss ${folderName(entry.path)}`}
        >
          <HugeiconsIcon icon={Cancel01Icon} />
        </Button>
      )}
    </div>
  );
}
