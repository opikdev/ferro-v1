import type { ConfiguredCommand, Project } from "@ferro/protocol/projects";
import { useState } from "react";

import { FadeScrollArea } from "@/components/fade-scroll-area.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";

import { useProjectConfig } from "../projects/use-project-config.ts";

const origin = (command: ConfiguredCommand | undefined) => {
  if (!command) return undefined;
  if (command.origin === "imported")
    return `From ${command.file ?? "another app"}. Saving here makes it Ferro's.`;
  if (command.origin === "guessed")
    return `Guessed from ${command.file ?? "the lockfile"}. Saving here makes it Ferro's.`;
  if (command.origin === "local")
    return "From .ferro/project.local.json, which only this Mac reads.";
  return undefined;
};

/** Setup command, dev server command and files to copy, kept in the repository. */
export function ProjectSetupFields({ project }: { project: Project }) {
  const { config, save } = useProjectConfig(project.id);
  if (!config) return null;
  return <SetupForm key={project.id} config={config} onSave={save} />;
}

function SetupForm({
  config,
  onSave,
}: {
  config: NonNullable<ReturnType<typeof useProjectConfig>["config"]>;
  onSave: ReturnType<typeof useProjectConfig>["save"];
}) {
  const [setup, setSetup] = useState(config.setup?.command ?? "");
  const [dev, setDev] = useState(config.dev?.command ?? "");
  const files = [...new Set([...config.copy, ...config.ignoredFiles])];
  const copying = new Set(config.copy);

  const commit = (key: "setup" | "dev", value: string, saved: string | undefined) => {
    const trimmed = value.trim();
    if (trimmed === (saved ?? "")) return;
    void onSave({ [key]: trimmed || null }).catch(() => {});
  };
  const toggle = (file: string, on: boolean) => {
    const next = on ? [...config.copy, file] : config.copy.filter((each) => each !== file);
    void onSave({ copy: next }).catch(() => {});
  };

  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="setup-command">Setup command</FieldLabel>
        <Input
          id="setup-command"
          value={setup}
          onChange={(event) => setSetup(event.target.value)}
          onBlur={() => commit("setup", setup, config.setup?.command)}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          placeholder="pnpm install"
          className="font-mono"
          spellCheck={false}
        />
        <FieldDescription>
          {origin(config.setup) ?? "Runs in each new worktree before the agent starts."}
        </FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="dev-command">Dev server command</FieldLabel>
        <Input
          id="dev-command"
          value={dev}
          onChange={(event) => setDev(event.target.value)}
          onBlur={() => commit("dev", dev, config.dev?.command)}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          placeholder="pnpm dev"
          className="font-mono"
          spellCheck={false}
        />
        {origin(config.dev) && <FieldDescription>{origin(config.dev)}</FieldDescription>}
      </Field>
      <FieldSet>
        <FieldLegend variant="label">Files to copy</FieldLegend>
        <FieldDescription>
          Files git ignores, such as .env, copied into each new worktree. Saved in .worktreeinclude.
        </FieldDescription>
        {files.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            This repository has no ignored files to copy.
          </p>
        ) : (
          <FadeScrollArea viewportClassName="max-h-56">
            <ul className="flex flex-col gap-1.5">
              {files.map((file) => (
                <li key={file}>
                  <Field orientation="horizontal">
                    <Checkbox
                      id={`copy-${file}`}
                      checked={copying.has(file)}
                      onCheckedChange={(checked) => toggle(file, checked)}
                    />
                    <FieldLabel htmlFor={`copy-${file}`} className="font-mono font-normal">
                      {file}
                    </FieldLabel>
                  </Field>
                </li>
              ))}
            </ul>
          </FadeScrollArea>
        )}
      </FieldSet>
    </FieldGroup>
  );
}
