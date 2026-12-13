import {
  PROJECT_NAME_MAX,
  TILE_LETTERS_MAX,
  TileColour,
  type Project,
} from "@ferro/protocol/projects";
import { cn } from "cn";
import { useState } from "react";

import { Button } from "@/components/ui/button.tsx";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group.tsx";
import { pickFolder, showInFinder } from "@/lib/files.ts";

import { useDaemon } from "../../app/daemon-context.tsx";
import { shortPath } from "../projects/project-copy.ts";
import { ProjectTile, TILE_NAMES, TILES_BY_HUE, tileLook } from "../projects/project-tile.tsx";
import { ProjectSetupFields } from "./project-setup-fields.tsx";
import { RemoveProjectDialog } from "./remove-project-dialog.tsx";

const LOCATE_FAILURES = {
  differentRepository: "That folder is a different repository.",
  notRepository: "That folder isn't a git repository.",
} as const;

/** One project's settings, each saved as it changes. */
export function ProjectDetail({ project }: { project: Project }) {
  const client = useDaemon();
  const [name, setName] = useState(project.name);
  const [letters, setLetters] = useState(project.letters);
  const [locateError, setLocateError] = useState<string | undefined>();
  const update = (change: { name?: string; colour?: TileColour; letters?: string }) =>
    client.request("projects.update", { projectId: project.id, ...change }).catch(() => {});

  const saveName = () => {
    const trimmed = name.trim();
    if (!trimmed) setName(project.name);
    else if (trimmed !== project.name) void update({ name: trimmed });
  };
  const saveLetters = () => {
    const trimmed = letters.trim().toUpperCase();
    if (!trimmed) setLetters(project.letters);
    else if (trimmed !== project.letters) void update({ letters: trimmed });
  };

  const locate = async () => {
    setLocateError(undefined);
    const path = await pickFolder("locate");
    if (!path) return;
    const result = await client.request("projects.locate", { projectId: project.id, path });
    if (!result.ok) setLocateError(LOCATE_FAILURES[result.reason]);
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 p-6">
      <div className="flex items-center gap-3">
        <ProjectTile colour={project.colour} letters={project.letters} />
        <h2 className="truncate text-lg font-medium">{project.name}</h2>
      </div>

      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="project-name">Name</FieldLabel>
          <Input
            id="project-name"
            value={name}
            maxLength={PROJECT_NAME_MAX}
            onChange={(event) => setName(event.target.value)}
            onBlur={saveName}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") {
                event.preventDefault();
                setName(project.name);
              }
            }}
          />
        </Field>

        <FieldSet>
          <FieldLegend variant="label">Tile</FieldLegend>
          <div className="flex items-center gap-4">
            <RadioGroup
              aria-label="Tile colour"
              value={project.colour}
              onValueChange={(value) => {
                const colour = TileColour.safeParse(value);
                if (colour.success) void update({ colour: colour.data });
              }}
              className="flex flex-wrap gap-1.5"
            >
              {TILES_BY_HUE.map((colour) => {
                const look = tileLook(colour);
                return (
                  <RadioGroupItem
                    key={colour}
                    value={colour}
                    aria-label={TILE_NAMES[colour]}
                    className={cn(
                      "size-6 rounded-md border-0 data-checked:ring-2 data-checked:ring-ring data-checked:ring-offset-2 data-checked:ring-offset-card",
                      look.className,
                    )}
                    style={look.style}
                  />
                );
              })}
            </RadioGroup>
            <Input
              aria-label="Tile letters"
              value={letters}
              maxLength={TILE_LETTERS_MAX}
              onChange={(event) => setLetters(event.target.value)}
              onBlur={saveLetters}
              onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
              className="w-14 text-center uppercase"
            />
          </div>
        </FieldSet>

        <Field>
          <FieldLabel>Location</FieldLabel>
          {project.missing ? (
            <div className="flex flex-col gap-2 rounded-md bg-destructive-tint p-3">
              <p className="text-xs">
                Nothing is at {shortPath(project.path)} any more. Locate it, or remove the project.
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={() => void locate()}>
                  Locate…
                </Button>
                {locateError && <span className="text-xs text-destructive">{locateError}</span>}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span
                className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground"
                title={project.path}
              >
                {shortPath(project.path)}
              </span>
              <Button size="sm" variant="outline" onClick={() => showInFinder(project.path)}>
                Show in Finder
              </Button>
            </div>
          )}
          <FieldDescription>Default branch: {project.defaultBranch}</FieldDescription>
        </Field>
      </FieldGroup>

      {!project.missing && <ProjectSetupFields project={project} />}

      <div className="border-t pt-6">
        <RemoveProjectDialog
          project={project}
          onRemove={() =>
            client.request("projects.remove", { projectId: project.id }).then(() => {})
          }
        />
      </div>
    </div>
  );
}
