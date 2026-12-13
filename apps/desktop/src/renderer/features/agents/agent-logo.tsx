import type { AgentId } from "@ferro/protocol/agents";
import Claude from "@thesvg/react/claude";
import Gemini from "@thesvg/react/gemini";
import OpenAI from "@thesvg/react/openai";
import { cn } from "cn";
import type { ComponentType, SVGProps } from "react";

/** The marks of the accounts people know; OpenAI's is one colour, so it takes the text colour. */
const LOGOS: Record<AgentId, ComponentType<SVGProps<SVGSVGElement>>> = {
  claude: Claude,
  codex: OpenAI,
  antigravity: Gemini,
};

/** An agent's mark, bare, so each is known at a glance. */
export function AgentLogo({ id, className }: { id: AgentId; className?: string }) {
  const Logo = LOGOS[id];
  return <Logo aria-hidden className={cn("size-5 shrink-0 text-foreground", className)} />;
}
