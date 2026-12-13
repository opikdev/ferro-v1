import type { Agent } from "@ferro/protocol/agents";
import { ArrowDown01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { useState, type ReactNode } from "react";

import { FadeScrollArea } from "@/components/fade-scroll-area.tsx";
import { Spinner } from "@/components/spinner.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { REVEAL_PANEL } from "@/lib/motion.ts";
import { CARD_ROW, ON_CARD } from "@/lib/surfaces.ts";

import { AgentLogo } from "./agent-logo.tsx";
import { AgentTaskHelp } from "./agent-task-help.tsx";
import {
  AGENT_NAMES,
  AGENT_TOOLS,
  agentDetails,
  agentView,
  briefView,
  type RowButton,
  type Tone,
} from "./agent-view.ts";

const TONES: Record<Tone, string> = {
  muted: "text-muted-foreground",
  progress: "text-progress",
  attention: "text-attention",
  destructive: "text-destructive",
};

export interface AgentRowProps {
  agent: Agent;
  onButton: (button: RowButton) => void;
  /** More controls inside Details, such as Settings' path field. */
  details?: ReactNode;
  /** Setup's row: what to do next, without versions or Details. */
  brief?: boolean;
}

/** One agent: its mark, name, one status line, what to do next, and Details on request. */
export function AgentRow({ agent, onButton, details, brief = false }: AgentRowProps) {
  const [open, setOpen] = useState(false);
  const view = brief ? briefView(agent) : agentView(agent);
  const name = AGENT_NAMES[agent.id];
  const facts = agentDetails(agent);
  const output = agent.task?.state === "failed" ? undefined : agent.lastCheck;
  const quiet = view.button?.kind === "run" && view.button.quiet;
  const hasDetails = !brief && (facts.length > 0 || Boolean(output) || Boolean(details));

  return (
    <Collapsible open={open} onOpenChange={setOpen} className={CARD_ROW}>
      <div className="flex items-center gap-3">
        <AgentLogo id={agent.id} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className="text-sm font-medium">{name}</span>
            <span className="truncate text-xs text-muted-foreground">{AGENT_TOOLS[agent.id]}</span>
          </span>
          {/* Reserves its line, so rows don't jump as checks finish. */}
          <output
            key={view.line}
            className={cn(
              "flex min-h-4 min-w-0 animate-in items-center gap-1.5 text-xs duration-fast fade-in motion-reduce:animate-none",
              TONES[view.tone],
              view.revealLate && "reveal-late",
            )}
          >
            {view.ready && !brief && (
              <HugeiconsIcon
                icon={CheckmarkCircle02Icon}
                aria-hidden
                className="size-3.5 shrink-0 text-progress"
              />
            )}
            <span className="truncate">{view.line}</span>
          </output>
        </div>
        {hasDetails && (
          <CollapsibleTrigger
            render={<Button variant="ghost" size="sm" className="text-muted-foreground" />}
            aria-label={`${name} details`}
          >
            Details
            <HugeiconsIcon
              icon={ArrowDown01Icon}
              data-icon="inline-end"
              className={cn("transition-transform duration-fast", open && "rotate-180")}
            />
          </CollapsibleTrigger>
        )}
        {/* Holds its place even when empty, so Details lines up across rows. */}
        <div className="flex w-20 shrink-0 justify-end">
          {view.working ? (
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <Spinner className="size-3.5" />
              {view.working}
            </span>
          ) : view.button ? (
            <RowAction
              button={view.button}
              name={name}
              quiet={quiet}
              command={agent.installCommand}
              onPress={onButton}
            />
          ) : (
            brief &&
            view.ready && (
              <span className="flex animate-in items-center gap-1.5 text-xs text-progress duration-base ease-out-quint zoom-in-75 fade-in motion-reduce:animate-none">
                <HugeiconsIcon icon={CheckmarkCircle02Icon} aria-hidden className="size-3.5" />
                Connected
              </span>
            )
          )}
        </div>
      </div>
      {agent.task && <AgentTaskHelp key={agent.task.terminalId} agent={agent} task={agent.task} />}
      <CollapsibleContent className={REVEAL_PANEL}>
        <div className="pt-3">
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-xs">
            {facts.map((fact) => (
              <div key={fact.label} className="contents">
                <dt className="text-muted-foreground">{fact.label}</dt>
                <dd className="min-w-0 break-words whitespace-pre-line">{fact.value}</dd>
              </div>
            ))}
          </dl>
          {details}
          {output && (
            <FadeScrollArea className="mt-3 rounded-md bg-muted" viewportClassName="max-h-40">
              <pre className="px-3 py-2 font-mono text-2xs whitespace-pre-wrap text-muted-foreground">
                {output}
              </pre>
            </FadeScrollArea>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

interface RowActionProps {
  button: RowButton;
  name: string;
  quiet: boolean | undefined;
  command: string;
  onPress: (button: RowButton) => void;
}

/** The row's one button; Install shows what it will run before it runs it. */
function RowAction({ button, name, quiet, command, onPress }: RowActionProps) {
  const props = {
    variant: quiet ? "ghost" : "secondary",
    size: "sm",
    className: cn("w-full", !quiet && ON_CARD),
    onClick: () => onPress(button),
    "aria-label": `${button.label} ${name}`,
  } as const;
  if (button.kind !== "run" || button.action !== "install")
    return <Button {...props}>{button.label}</Button>;
  return (
    <Tooltip>
      <TooltipTrigger render={<Button {...props} />}>{button.label}</TooltipTrigger>
      <TooltipContent side="bottom" align="end" className="max-w-md">
        Runs <span className="font-mono break-all">{command}</span>
      </TooltipContent>
    </Tooltip>
  );
}
