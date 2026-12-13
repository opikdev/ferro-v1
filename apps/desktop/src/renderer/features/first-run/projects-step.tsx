import type { Project, Suggestion } from "@ferro/protocol/projects";
import { FolderUploadIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";

import { FadeScrollArea } from "@/components/fade-scroll-area.tsx";

import { AddProjectWays } from "../projects/add-project-ways.tsx";
import { PendingRows, pendingOf } from "../projects/pending-rows.tsx";
import { addedNote } from "../projects/project-copy.ts";
import { ProjectRow } from "../projects/project-row.tsx";
import { SuggestionList } from "../projects/suggestion-list.tsx";
import type { useAddProject } from "../projects/use-add-project.ts";

export interface ProjectsStepProps {
  projects: readonly Project[];
  suggestions: readonly Suggestion[];
  ticked: ReadonlySet<string>;
  adding: ReturnType<typeof useAddProject>;
  onToggle: (path: string, ticked: boolean) => void;
  onChoose: () => void;
  onRemove: (project: Project) => void;
}

/** Optional: ways to add, projects added, ones on their way in, and detected projects to tick. */
export function ProjectsStep({
  projects,
  suggestions,
  ticked,
  adding,
  onToggle,
  onChoose,
  onRemove,
}: ProjectsStepProps) {
  const pending = pendingOf(adding.entries);
  const notes = new Map(
    adding.entries.flatMap((entry) =>
      entry.state === "added" ? [[entry.project.id, addedNote(entry.project.name, entry.via)]] : [],
    ),
  );
  const added = new Set(projects.map((project) => project.path));
  const open = suggestions.filter((suggestion) => !added.has(suggestion.path));
  const empty = projects.length === 0 && pending.length === 0 && open.length === 0;

  return (
    <section aria-label="Projects" className="flex min-h-0 flex-col gap-3">
      <p className="text-center text-sm text-muted-foreground">Optional. Add folders to work in.</p>
      <AddProjectWays adding={adding} onOpenFolder={onChoose} />
      {empty ? (
        <button
          type="button"
          onClick={onChoose}
          className="flex flex-col items-center gap-1.5 rounded-xl bg-surface px-6 py-6 text-center transition-colors duration-fast outline-none hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-ring/30"
        >
          <HugeiconsIcon icon={FolderUploadIcon} className="size-4 text-muted-foreground" />
          <span className="text-sm">Drop a folder here</span>
        </button>
      ) : (
        // Takes only the height its rows need, and gives it up first when the window is short.
        <>
          {(projects.length > 0 || pending.length > 0) && (
            // Shares the height with the detected list below, and keeps at least a row in view.
            <FadeScrollArea
              className={cn("flex min-h-14 flex-col", open.length > 0 && "max-h-48")}
              viewportClassName="h-auto min-h-0"
            >
              <div className="flex flex-col gap-cards">
                {projects.map((project) => (
                  <ProjectRow
                    key={project.id}
                    project={project}
                    note={notes.get(project.id)}
                    onRemove={() => onRemove(project)}
                  />
                ))}
                <PendingRows adding={adding} />
              </div>
            </FadeScrollArea>
          )}
          {open.length > 0 && (
            <SuggestionList suggestions={open} ticked={ticked} onToggle={onToggle} />
          )}
        </>
      )}
    </section>
  );
}
