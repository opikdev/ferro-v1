import type { Project } from "@ferro/protocol/projects";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";

interface RemoveProjectDialogProps {
  project: Project;
  onRemove: () => Promise<void>;
}

/** Removing archives the project in Ferro; the folder and its worktrees stay on disk. */
export function RemoveProjectDialog({ project, onRemove }: RemoveProjectDialogProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        Remove project…
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {project.name} from Ferro?</AlertDialogTitle>
          <AlertDialogDescription>
            Its threads are archived. The folder and its worktrees stay on disk. Adding the folder
            again brings everything back.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => void onRemove()}>
            Remove project
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
