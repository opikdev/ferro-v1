import { z } from "zod";

import { ProjectId, TerminalId } from "./ids.ts";

/** Around the colour wheel, ordered so each next pick sits far from the last; slate is neutral. */
export const TILE_COLOURS = [
  "lime",
  "violet",
  "orange",
  "cyan",
  "pink",
  "green",
  "blue",
  "amber",
  "red",
  "teal",
  "indigo",
  "yellow",
  "slate",
] as const;
export const TileColour = z.enum(TILE_COLOURS);
export type TileColour = z.infer<typeof TileColour>;

export const PROJECT_NAME_MAX = 60;
export const TILE_LETTERS_MAX = 2;

const WORD_BREAKS = /[\s._-]+|(?<=[a-z])(?=[A-Z])/;

/** A new tile's letters: initials of the first words, `my-app` → MA, or one letter, `ferro` → F. */
export function tileLetters(name: string): string {
  const words = name.split(WORD_BREAKS).filter(Boolean);
  const letters = words.length > 1 ? words.map((word) => word.charAt(0)).join("") : name.charAt(0);
  return (letters || "?").slice(0, TILE_LETTERS_MAX).toUpperCase();
}

export const ProjectName = z.string().trim().min(1).max(PROJECT_NAME_MAX);

export const Project = z.object({
  id: ProjectId,
  name: ProjectName,
  path: z.string(),
  defaultBranch: z.string(),
  /** The first commit's hash: the project's identity when its folder moves. */
  rootCommit: z.string(),
  colour: TileColour,
  letters: z.string().min(1).max(TILE_LETTERS_MAX),
  addedAt: z.iso.datetime(),
  /** The folder is gone from its path; Locate relinks it. */
  missing: z.boolean(),
});
export type Project = z.infer<typeof Project>;

/** How a picked folder became the repository Ferro adds. */
export const AddedVia = z.enum(["folder", "parent", "worktree"]);
export type AddedVia = z.infer<typeof AddedVia>;

/** What a folder is, as far as adding it goes; every case but `repository` needs the user. */
export const Inspection = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("repository"),
    root: z.string(),
    name: z.string(),
    via: AddedVia,
    /** A project removed earlier at this path, brought back with its threads. */
    restores: ProjectId.optional(),
  }),
  z.object({ kind: z.literal("notRepository"), path: z.string() }),
  z.object({ kind: z.literal("noCommits"), root: z.string() }),
  z.object({ kind: z.literal("bare"), path: z.string() }),
  /** Git refuses a folder another user owns until it is on git's safe list. */
  z.object({ kind: z.literal("untrusted"), path: z.string() }),
  z.object({ kind: z.literal("existing"), projectId: ProjectId, name: z.string() }),
  z.object({ kind: z.literal("gitMissing") }),
  /** A fix ran and git refused, such as a first commit with no name and email set. */
  z.object({ kind: z.literal("gitFailed"), path: z.string(), detail: z.string() }),
  z.object({ kind: z.literal("unreadable"), path: z.string(), detail: z.string() }),
]);
export type Inspection = z.infer<typeof Inspection>;

/** The fixes the add check can offer, each the button for one inspection case. */
export const AddFix = z.enum(["initGit", "firstCommit", "trust"]);
export type AddFix = z.infer<typeof AddFix>;

export const AddResult = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), project: Project, via: AddedVia }),
  z.object({ ok: z.literal(false), inspection: Inspection }),
]);
export type AddResult = z.infer<typeof AddResult>;

/** Why a clone or a new project couldn't start; a clone that fails later says so in its terminal. */
export const NewProjectProblem = z.enum([
  /** Not a repository address Ferro can read. */
  "badSource",
  /** Not a name a folder can have. */
  "badName",
  "exists",
  "noParent",
  "gitMissing",
  "gitFailed",
]);
export type NewProjectProblem = z.infer<typeof NewProjectProblem>;

const NewProjectFailure = z.object({
  ok: z.literal(false),
  problem: NewProjectProblem,
  /** The folder the problem is about, or git's own words for `gitFailed`. */
  detail: z.string().optional(),
});

/** A clone runs in a terminal, so it shows progress and can be cancelled; its folder is added after. */
export const CloneStarted = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), terminalId: TerminalId, path: z.string(), name: z.string() }),
  NewProjectFailure,
]);
export type CloneStarted = z.infer<typeof CloneStarted>;

export const Created = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), project: Project }),
  NewProjectFailure,
]);
export type Created = z.infer<typeof Created>;

export const Suggestion = z.object({
  path: z.string(),
  name: z.string(),
  sessions: z.number().int().positive(),
  lastUsedAt: z.iso.datetime(),
});
export type Suggestion = z.infer<typeof Suggestion>;

/** Where a setting came from: ours, the per-machine override, another app's file, or a guess. */
export const ConfigOrigin = z.enum(["ferro", "local", "imported", "guessed"]);
export type ConfigOrigin = z.infer<typeof ConfigOrigin>;

export const ConfiguredCommand = z.object({
  command: z.string().min(1),
  origin: ConfigOrigin,
  /** The file it was read from, such as `t3.json`, when not ours. */
  file: z.string().optional(),
});
export type ConfiguredCommand = z.infer<typeof ConfiguredCommand>;

export const ProjectConfig = z.object({
  setup: ConfiguredCommand.optional(),
  dev: ConfiguredCommand.optional(),
  /** Lines of `.worktreeinclude`: gitignored files copied into each new worktree. */
  copy: z.array(z.string()),
  /** Gitignored files in the checkout, offered as ticks for `copy`. */
  ignoredFiles: z.array(z.string()),
});
export type ProjectConfig = z.infer<typeof ProjectConfig>;

export const ProjectConfigChange = z.object({
  projectId: ProjectId,
  /** Null clears the setting; absent leaves it. */
  setup: z.string().trim().min(1).nullable().optional(),
  dev: z.string().trim().min(1).nullable().optional(),
  copy: z.array(z.string().trim().min(1)).optional(),
});
export type ProjectConfigChange = z.infer<typeof ProjectConfigChange>;
