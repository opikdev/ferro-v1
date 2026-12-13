import type { AddedVia, Inspection } from "@ferro/protocol/projects";

import type { NewProjectRefusal } from "./use-add-project.ts";

const HOME_PATTERN = /^\/Users\/[^/]+(?=\/|$)/;

/** `~/code/ferro` rather than the full path, as Finder and the shell show it. */
export const shortPath = (path: string) => path.replace(HOME_PATTERN, "~");

const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 60 * 60 * 1000],
  ["month", 30 * 24 * 60 * 60 * 1000],
  ["week", 7 * 24 * 60 * 60 * 1000],
  ["day", 24 * 60 * 60 * 1000],
  ["hour", 60 * 60 * 1000],
  ["minute", 60 * 1000],
];

function timeAgo(iso: string, now = Date.now()): string {
  const elapsed = Date.parse(iso) - now;
  for (const [unit, size] of UNITS) {
    if (Math.abs(elapsed) >= size) return RELATIVE.format(Math.round(elapsed / size), unit);
  }
  return "just now";
}

export const usedLine = (lastUsedAt: string, now = Date.now()) =>
  `Used ${timeAgo(lastUsedAt, now)}`;

/** Why a clone or a new project couldn't start, and what to do instead. */
export function refusalCopy({ problem, detail }: NewProjectRefusal): string {
  switch (problem) {
    case "badSource":
      return "Enter a repository address, like github.com/acme/web or acme/web.";
    case "badName":
      return "Use a name without slashes or colons that doesn't start with a dot.";
    case "exists":
      return `${detail ? shortPath(detail) : "That folder"} is already there. Choose another name or place.`;
    case "noParent":
      return "That place isn't there anymore. Choose another.";
    case "gitMissing":
      return "Ferro needs Git first, which comes with Apple's developer tools.";
    case "gitFailed":
      return detail || "Git couldn't create it.";
  }
}

export const addedNote = (name: string, via: AddedVia): string | undefined => {
  if (via === "parent") return `Added ${name}, the repository this folder is in`;
  if (via === "worktree") return `Added ${name} from its main checkout`;
  return undefined;
};

export type FixButton =
  | { kind: "fix"; fix: "initGit" | "firstCommit" | "trust"; label: string }
  | { kind: "installGit"; label: string };

/** What went wrong adding a folder, in words, with the one button that fixes it. */
export function problemCopy(inspection: Exclude<Inspection, { kind: "repository" }>): {
  text: string;
  button?: FixButton;
} {
  switch (inspection.kind) {
    case "notRepository":
      return {
        text: "This folder isn't a git repository.",
        button: { kind: "fix", fix: "initGit", label: "Set up git" },
      };
    case "noCommits":
      return {
        text: "This repository has no commits yet.",
        button: { kind: "fix", fix: "firstCommit", label: "Create first commit" },
      };
    case "bare":
      return { text: "Ferro needs a folder with your files, not a bare repository." };
    case "untrusted":
      return {
        text: "Git doesn't trust this folder.",
        button: { kind: "fix", fix: "trust", label: "Trust it" },
      };
    case "existing":
      return { text: `${inspection.name} is already added` };
    case "gitMissing":
      return {
        text: "Ferro needs Git to add projects.",
        button: { kind: "installGit", label: "Install developer tools" },
      };
    case "unreadable":
      return { text: "Ferro can't open this folder. Check its permissions in Finder." };
    case "gitFailed":
      return { text: inspection.detail || "Git couldn't finish." };
  }
}
