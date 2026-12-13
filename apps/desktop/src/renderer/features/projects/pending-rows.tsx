import { AddingRow } from "./adding-row.tsx";
import { CloneRow } from "./clone-row.tsx";
import type { Adding, useAddProject } from "./use-add-project.ts";

export type Pending = Exclude<Adding, { state: "added" }>;

/** A first commit goes in the repository's root, which may be above the folder picked. */
const fixTarget = (entry: Pending) =>
  entry.state === "problem" && entry.inspection.kind === "noCommits"
    ? entry.inspection.root
    : entry.path;

export const pendingOf = (entries: readonly Adding[]) =>
  entries.filter((entry): entry is Pending => entry.state !== "added");

/** Projects on their way in, each with what it's doing or the fix it needs. */
export function PendingRows({ adding }: { adding: ReturnType<typeof useAddProject> }) {
  return pendingOf(adding.entries).map((entry) =>
    entry.state === "cloning" || entry.state === "cloneFailed" ? (
      <CloneRow
        key={entry.path}
        entry={entry}
        onCancel={() => adding.cancelClone(entry.path)}
        onRetry={() => {
          if (entry.state !== "cloneFailed") return;
          adding.dismiss(entry.path);
          void adding.clone(entry.source, entry.path.slice(0, entry.path.lastIndexOf("/")));
        }}
        onDismiss={() => adding.dismiss(entry.path)}
      />
    ) : (
      <AddingRow
        key={entry.path}
        entry={entry}
        onFix={(fix) => void adding.add(fixTarget(entry), fix)}
        onInstallGit={() => adding.installGit(entry.path)}
        onDismiss={() => adding.dismiss(entry.path)}
      />
    ),
  );
}
