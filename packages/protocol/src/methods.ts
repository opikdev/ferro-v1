import { z } from "zod";

import { Agent, AgentAction, AgentId } from "./agents.ts";
import { Health } from "./health.ts";
import { ProjectId, TerminalId } from "./ids.ts";
import {
  AddFix,
  AddResult,
  CloneStarted,
  Created,
  Inspection,
  Project,
  ProjectConfig,
  ProjectConfigChange,
  ProjectName,
  Suggestion,
  TILE_LETTERS_MAX,
  TileColour,
} from "./projects.ts";
import { SetupState } from "./setup.ts";
import { TerminalSize, TerminalSnapshot } from "./terminals.ts";

interface MethodSchema {
  params: z.ZodType;
  result: z.ZodType;
}

const none = z.object({}).strict();
const done = z.object({ ok: z.literal(true) });
const byProject = z.object({ projectId: ProjectId }).strict();
const byTerminal = z.object({ terminalId: TerminalId }).strict();
const folder = z.string().startsWith("/");

const methods = {
  "daemon.health": { params: none, result: Health },

  "setup.state": { params: none, result: SetupState },
  "setup.finish": { params: none, result: SetupState },

  "agents.list": { params: none, result: z.array(Agent) },
  "agents.check": { params: z.object({ agent: AgentId.optional() }).strict(), result: done },
  "agents.run": {
    params: z.object({ agent: AgentId, action: AgentAction }).strict(),
    result: z.object({ terminalId: TerminalId }),
  },
  "agents.setPath": {
    params: z.object({ agent: AgentId, path: z.string().min(1).nullable() }).strict(),
    result: Agent,
  },

  "terminal.read": { params: byTerminal, result: TerminalSnapshot },
  "terminal.input": {
    params: z.object({ terminalId: TerminalId, data: z.string() }).strict(),
    result: done,
  },
  "terminal.resize": {
    params: z.object({ terminalId: TerminalId, size: TerminalSize }).strict(),
    result: done,
  },
  "terminal.stop": { params: byTerminal, result: done },

  "projects.list": { params: none, result: z.array(Project) },
  "projects.suggest": { params: none, result: z.array(Suggestion) },
  "projects.inspect": {
    params: z.object({ path: z.string().min(1) }).strict(),
    result: Inspection,
  },
  "projects.add": {
    params: z.object({ path: z.string().min(1), fix: AddFix.optional() }).strict(),
    result: AddResult,
  },
  /** Where clones and new projects go unless the user picks elsewhere. */
  "projects.location": { params: none, result: z.object({ parent: folder }) },
  "projects.clone": {
    params: z.object({ source: z.string().trim().min(1), parent: folder }).strict(),
    result: CloneStarted,
  },
  "projects.create": {
    params: z.object({ name: ProjectName, parent: folder }).strict(),
    result: Created,
  },
  /** Opens Apple's developer tools installer when git is missing. */
  "projects.installGit": { params: none, result: done },
  "projects.update": {
    params: z
      .object({
        projectId: ProjectId,
        name: ProjectName.optional(),
        colour: TileColour.optional(),
        letters: z.string().trim().min(1).max(TILE_LETTERS_MAX).optional(),
      })
      .strict(),
    result: Project,
  },
  "projects.remove": { params: byProject, result: done },
  "projects.locate": {
    params: z.object({ projectId: ProjectId, path: z.string().min(1) }).strict(),
    result: z.discriminatedUnion("ok", [
      z.object({ ok: z.literal(true), project: Project }),
      z.object({ ok: z.literal(false), reason: z.enum(["differentRepository", "notRepository"]) }),
    ]),
  },
  "projects.config.read": { params: byProject, result: ProjectConfig },
  "projects.config.write": { params: ProjectConfigChange.strict(), result: ProjectConfig },
} as const satisfies Record<string, MethodSchema>;

export type MethodName = keyof typeof methods;
export type MethodParams<M extends MethodName> = z.infer<(typeof methods)[M]["params"]>;
export type MethodResult<M extends MethodName> = z.infer<(typeof methods)[M]["result"]>;

type MethodSchemas = {
  [M in MethodName]: { params: z.ZodType<MethodParams<M>>; result: z.ZodType<MethodResult<M>> };
};

/**
 * Every request the client can make; both ends validate params and results against these.
 * Typed per method, so generic code can follow a method name to its types.
 */
export const METHODS: MethodSchemas = methods;

export const MethodName = z.custom<MethodName>(
  (value) => typeof value === "string" && Object.hasOwn(methods, value),
  "Unknown method",
);
