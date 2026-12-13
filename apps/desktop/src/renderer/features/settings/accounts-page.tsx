import type { Agent } from "@ferro/protocol/agents";
import { useState } from "react";

import { Button } from "@/components/ui/button.tsx";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";

import { useDaemon, useDaemonState } from "../../app/daemon-context.tsx";
import { AGENT_TOOLS } from "../agents/agent-view.ts";
import { AgentsCard } from "../agents/agents-card.tsx";
import { SettingsPageLayout } from "./settings-page.tsx";

/** The agents as in First run, plus which program Ferro runs for each. */
const programPath = (agent: Agent) => <ProgramPath agent={agent} />;

export function AccountsPage() {
  const { agents = [] } = useDaemonState();
  return (
    <SettingsPageLayout
      title="AI accounts"
      description="The AI accounts Ferro uses, and the program behind each."
    >
      <AgentsCard agents={agents} details={programPath} />
    </SettingsPageLayout>
  );
}

function ProgramPath({ agent }: { agent: Agent }) {
  const client = useDaemon();
  const [path, setPath] = useState(agent.customPath ?? "");
  const [saving, setSaving] = useState(false);
  const id = `${agent.id}-path`;
  const choose = async (next: string | null) => {
    setSaving(true);
    try {
      await client.request("agents.setPath", { agent: agent.id, path: next });
      if (next === null) setPath("");
    } finally {
      setSaving(false);
    }
  };
  const copies = agent.otherCopies;

  return (
    <div className="mt-4 flex flex-col gap-3 border-t pt-4">
      {copies.length > 0 && !agent.customPath && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">Other copies</span>
          {copies.map((copy) => (
            <div key={copy} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                {copy}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => void choose(copy)}
              >
                Use this copy
              </Button>
            </div>
          ))}
        </div>
      )}
      <Field>
        <FieldLabel htmlFor={id}>Custom path</FieldLabel>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void choose(path.trim() || null);
          }}
        >
          <Input
            id={id}
            value={path}
            onChange={(event) => setPath(event.target.value)}
            placeholder={agent.copy?.path ?? `Where ${AGENT_TOOLS[agent.id]} is installed`}
            className="font-mono"
            spellCheck={false}
          />
          <Button
            type="submit"

            disabled={saving || path.trim() === (agent.customPath ?? "")}
          >
            Use
          </Button>
          {agent.customPath && (
            <Button
              type="button"

              variant="ghost"
              disabled={saving}
              onClick={() => void choose(null)}
            >
              Find automatically
            </Button>
          )}
        </form>
        {agent.customPath && agent.status.status === "notInstalled" ? (
          <FieldDescription className="text-destructive">No program at this path</FieldDescription>
        ) : (
          <FieldDescription>
            Leave empty to find it on your PATH and the usual install folders.
          </FieldDescription>
        )}
      </Field>
    </div>
  );
}
