import type { Project } from "@ferro/protocol/projects";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";

import { Button } from "@/components/ui/button.tsx";
import { CARD_ROW } from "@/lib/surfaces.ts";

import { shortPath } from "./project-copy.ts";
import { ProjectTile } from "./project-tile.tsx";

interface ProjectRowProps {
  project: Project;
  /** Shown under the name, such as "Added ferro from its main checkout". */
  note?: string | undefined;
  onRemove: () => void;
}

/** An added project in First run: its tile, name and place, and Remove. */
export function ProjectRow({ project, note, onRemove }: ProjectRowProps) {
  return (
    <div className={cn(CARD_ROW, "group flex items-center gap-3")}>
      <ProjectTile colour={project.colour} letters={project.letters} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{project.name}</span>
        <span className="truncate text-xs text-muted-foreground" title={project.path}>
          {note ?? shortPath(project.path)}
        </span>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
        onClick={onRemove}
        aria-label={`Remove ${project.name}`}
      >
        <HugeiconsIcon icon={Cancel01Icon} />
      </Button>
    </div>
  );
}
