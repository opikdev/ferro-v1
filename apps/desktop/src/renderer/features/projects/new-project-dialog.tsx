import { folderNameProblem, parseCloneSource } from "@ferro/protocol/new-project";
import { cn } from "cn";
import { useState } from "react";

import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { DIALOG_FIELD, FLAT_DIALOG } from "@/lib/surfaces.ts";

import { refusalCopy, shortPath } from "./project-copy.ts";
import type { NewProjectRefusal } from "./use-add-project.ts";

export type NewProjectWay = "clone" | "create";

/** A link inside a line of text: underlined when focused, as links are, rather than haloed. */
const INLINE_LINK =
  "h-auto p-0 text-xs font-normal text-foreground focus-visible:border-transparent focus-visible:underline focus-visible:ring-0";

interface Form {
  title: string;
  description: string;
  field: string;
  placeholder: string;
  submit: string;
  folderOf: (value: string) => string | undefined;
}

const FORMS: Record<NewProjectWay, Form> = {
  clone: {
    title: "Clone a project",
    description: "Paste a link to a project online.",
    field: "Link",
    placeholder: "github.com/acme/web",
    submit: "Clone",
    folderOf: (value) => parseCloneSource(value)?.name,
  },
  create: {
    title: "New project",
    description: "Starts as an empty folder.",
    field: "Name",
    placeholder: "My project",
    submit: "Create",
    folderOf: (value) => {
      const name = value.trim();
      return name && !folderNameProblem(name) ? name : undefined;
    },
  },
};

interface NewProjectDialogProps {
  way: NewProjectWay;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where the project goes; undefined until the daemon's guess arrives. */
  parent: string | undefined;
  onChangeParent: () => void;
  onSubmit: (value: string, parent: string) => Promise<NewProjectRefusal | undefined>;
  onInstallGit: () => void;
}

/** One field, and the folder it will make, shown before anything happens. */
export function NewProjectDialog({ way, open, onOpenChange, ...form }: NewProjectDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(FLAT_DIALOG, "sm:max-w-sm")}>
        <NewProjectForm key={way} way={way} onDone={() => onOpenChange(false)} {...form} />
      </DialogContent>
    </Dialog>
  );
}

function NewProjectForm({
  way,
  parent,
  onChangeParent,
  onSubmit,
  onInstallGit,
  onDone,
}: Omit<NewProjectDialogProps, "open" | "onOpenChange"> & { onDone: () => void }) {
  const form = FORMS[way];
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<NewProjectRefusal | undefined>();
  const folder = form.folderOf(value);

  const submit = async () => {
    if (!parent || !folder || busy) return;
    setBusy(true);
    setRefusal(undefined);
    const refused = await onSubmit(value.trim(), parent).catch(
      (error: unknown): NewProjectRefusal => ({ problem: "gitFailed", detail: String(error) }),
    );
    setBusy(false);
    if (refused) setRefusal(refused);
    else onDone();
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>{form.title}</DialogTitle>
        <DialogDescription>{form.description}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <Input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setRefusal(undefined);
          }}
          placeholder={form.placeholder}
          aria-label={form.field}
          className={DIALOG_FIELD}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={refusal ? true : undefined}
        />
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <span className="min-w-0 truncate" title={parent}>
            Saves to{" "}
            <span className="text-foreground">
              {parent ? `${shortPath(parent)}/${folder ?? "…"}` : "…"}
            </span>
          </span>
          <Button
            type="button"
            variant="link"
            className={cn(INLINE_LINK, "shrink-0")}
            onClick={onChangeParent}
          >
            Change
          </Button>
        </p>
        {refusal && (
          <p role="alert" className="flex flex-wrap items-center gap-x-2 text-xs text-destructive">
            {refusalCopy(refusal)}
            {refusal.problem === "gitMissing" && (
              <Button type="button" variant="link" className={INLINE_LINK} onClick={onInstallGit}>
                Install developer tools
              </Button>
            )}
          </p>
        )}
      </div>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
        <Button type="submit" className="px-5" disabled={!folder || !parent || busy}>
          {form.submit}
        </Button>
      </DialogFooter>
    </form>
  );
}
