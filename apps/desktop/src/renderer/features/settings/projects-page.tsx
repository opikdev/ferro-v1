import type { ProjectId } from "@ferro/protocol/ids";
import { cn } from "cn";
import { useState } from "react";

import { FadeScrollArea } from "@/components/fade-scroll-area.tsx";
import { pickFolder } from "@/lib/files.ts";

import { useDaemonState } from "../../app/daemon-context.tsx";
import { AddProjectWays } from "../projects/add-project-ways.tsx";
import { PendingRows, pendingOf } from "../projects/pending-rows.tsx";
import { shortPath } from "../projects/project-copy.ts";
import { ProjectTile } from "../projects/project-tile.tsx";
import { useAddProject } from "../projects/use-add-project.ts";
import { ProjectDetail } from "./project-detail.tsx";
import { SettingsPageLayout } from "./settings-page.tsx";

/** Every project: a list to pick from, and the picked one's settings beside it. */
export function ProjectsPage() {
  const { projects = [] } = useDaemonState();
  const adding = useAddProject();
  const [chosen, setChosen] = useState<ProjectId | undefined>();
  const selected = projects.find((project) => project.id === chosen) ?? projects[0];
  const pending = pendingOf(adding.entries);
  // A clone or new project that just landed is shown, as a picked folder is.
  const landed = adding.entries.find((entry) => entry.state === "added");
  if (landed) {
    setChosen(landed.project.id);
    adding.dismiss(landed.path);
  }

  const add = async () => {
    const path = await pickFolder("add");
    if (!path) return;
    const result = await adding.add(path);
    if (result.state === "problem" && result.inspection.kind === "existing") {
      setChosen(result.inspection.projectId);
      adding.dismiss(path);
    }
  };

  return (
    <SettingsPageLayout
      title="Projects"
      description="The folders you work in, and how each new copy of one is set up."
    >
      <AddProjectWays adding={adding} onOpenFolder={() => void add()} />
      {pending.length > 0 && (
        <div className="flex flex-col gap-cards">
          <PendingRows adding={adding} />
        </div>
      )}
      {projects.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          No projects yet. Add one to start a thread in it.
        </p>
      ) : (
        <div className="flex min-h-96 overflow-hidden rounded-lg border bg-card">
          {/* The list scrolls on its own, so a long one keeps the chosen project in view. */}
          <FadeScrollArea className="w-60 shrink-0 border-r" viewportClassName="max-h-[560px]">
            <ul aria-label="Projects" className="flex flex-col gap-0.5 p-2">
              {projects.map((project) => (
                <li key={project.id}>
                  <button
                    type="button"
                    aria-current={project.id === selected?.id ? "true" : undefined}
                    onClick={() => setChosen(project.id)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring/50",
                      project.id === selected?.id && "bg-selected hover:bg-selected",
                    )}
                  >
                    <ProjectTile colour={project.colour} letters={project.letters} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm">{project.name}</span>
                      <span
                        className={cn(
                          "truncate text-xs",
                          project.missing ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        {project.missing ? "Folder not found" : shortPath(project.path)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </FadeScrollArea>
          {selected && <ProjectDetail key={selected.id} project={selected} />}
        </div>
      )}
    </SettingsPageLayout>
  );
}
