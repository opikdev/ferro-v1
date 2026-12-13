import { FolderAddIcon, FolderOpenIcon, Link01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";

import { Kbd } from "@/components/ui/kbd.tsx";

import { useDaemon } from "../../app/daemon-context.tsx";
import { NewProjectDialog, type NewProjectWay } from "./new-project-dialog.tsx";
import type { useAddProject } from "./use-add-project.ts";
import { useProjectLocation } from "./use-project-location.ts";

interface AddProjectWaysProps {
  adding: ReturnType<typeof useAddProject>;
  onOpenFolder: () => void;
}

/** The three ways in: a folder on this Mac, a project online, or a new one. */
export function AddProjectWays({ adding, onOpenFolder }: AddProjectWaysProps) {
  const client = useDaemon();
  const location = useProjectLocation();
  const [open, setOpen] = useState(false);
  // Kept while the dialog closes, so it fades out with its own words.
  const [way, setWay] = useState<NewProjectWay>("clone");
  const show = (next: NewProjectWay) => {
    setWay(next);
    setOpen(true);
  };

  return (
    <>
      <div className="grid grid-cols-3 gap-cards">
        <WayButton
          icon={<HugeiconsIcon icon={FolderOpenIcon} className="size-4" />}
          label="Open folder"
          onClick={onOpenFolder}
        >
          On this Mac <Kbd className="ml-1 bg-surface-control">⌘O</Kbd>
        </WayButton>
        <WayButton
          icon={<HugeiconsIcon icon={Link01Icon} className="size-4" />}
          label="Clone"
          onClick={() => show("clone")}
        >
          From a link
        </WayButton>
        <WayButton
          icon={<HugeiconsIcon icon={FolderAddIcon} className="size-4" />}
          label="New project"
          onClick={() => show("create")}
        >
          Start empty
        </WayButton>
      </div>
      <NewProjectDialog
        way={way}
        open={open}
        onOpenChange={setOpen}
        parent={location.parent}
        onChangeParent={location.change}
        onSubmit={way === "clone" ? adding.clone : adding.create}
        onInstallGit={() => void client.request("projects.installGit", {}).catch(() => {})}
      />
    </>
  );
}

interface WayButtonProps {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  onClick: () => void;
}

function WayButton({ icon, label, children, onClick }: WayButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-start gap-2 rounded-xl bg-surface px-3.5 py-3 text-left transition-colors duration-fast outline-none hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-ring/30"
    >
      <span aria-hidden className="flex size-4 items-center justify-center text-muted-foreground">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{label}</span>
        <span className="flex items-center truncate text-xs text-muted-foreground">{children}</span>
      </span>
    </button>
  );
}
