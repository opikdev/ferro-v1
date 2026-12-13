import type { TerminalId } from "@ferro/protocol/ids";
import type {
  AddFix,
  AddedVia,
  Inspection,
  NewProjectProblem,
  Project,
} from "@ferro/protocol/projects";
import { useEffect, useRef, useState } from "react";

import { useDaemon } from "../../app/daemon-context.tsx";
import { failureDetails, failureReason } from "../terminal/failure-reason.ts";
import { openTerminalSession, type TerminalSession } from "../terminal/terminal-session.ts";
import { cloneProgress, type CloneProgress } from "./clone-progress.ts";

/** How often to look for git while Apple's installer runs. */
const GIT_POLL_MS = 3_000;

export type Adding =
  | { state: "working"; path: string }
  | { state: "problem"; path: string; inspection: Exclude<Inspection, { kind: "repository" }> }
  | { state: "waitingForGit"; path: string }
  | { state: "cloning"; path: string; name: string; progress: CloneProgress }
  | {
      state: "cloneFailed";
      path: string;
      name: string;
      source: string;
      reason: string | undefined;
      details: string;
    }
  | { state: "added"; path: string; project: Project; via: AddedVia };

export interface NewProjectRefusal {
  problem: NewProjectProblem;
  detail?: string | undefined;
}

/**
 * Adds projects, one entry per folder: picked or dropped folders, clones and new repositories.
 * Each ends added, or with a problem and the fix for it.
 */
export function useAddProject() {
  const client = useDaemon();
  const [entries, setEntries] = useState<readonly Adding[]>([]);
  const polls = useRef(new Map<string, ReturnType<typeof setInterval>>());
  const clones = useRef(new Map<string, TerminalSession>());
  const cancelled = useRef(new Set<string>());

  const put = (entry: Adding) =>
    setEntries((current) => [...current.filter((each) => each.path !== entry.path), entry]);
  const drop = (path: string) =>
    setEntries((current) => current.filter((each) => each.path !== path));

  const stopPolling = (path: string) => {
    clearInterval(polls.current.get(path));
    polls.current.delete(path);
  };
  useEffect(() => {
    const running = polls.current;
    const watching = clones.current;
    // The daemon finishes and adds a clone by itself; the window only stops watching.
    return () => {
      running.forEach((timer) => clearInterval(timer));
      watching.forEach((session) => session.close());
    };
  }, []);

  const add = async (path: string, fix?: AddFix): Promise<Adding> => {
    put({ state: "working", path });
    try {
      const result = await client.request("projects.add", fix ? { path, fix } : { path });
      const entry: Adding = result.ok
        ? { state: "added", path, project: result.project, via: result.via }
        : result.inspection.kind === "repository"
          ? { state: "working", path }
          : { state: "problem", path, inspection: result.inspection };
      put(entry);
      return entry;
    } catch (error) {
      const entry: Adding = {
        state: "problem",
        path,
        inspection: {
          kind: "unreadable",
          path,
          detail: error instanceof Error ? error.message : String(error),
        },
      };
      put(entry);
      return entry;
    }
  };

  /** Opens Apple's installer, then adds the folder by itself once git answers. */
  const installGit = async (path: string) => {
    put({ state: "waitingForGit", path });
    await client.request("projects.installGit", {}).catch(() => {});
    stopPolling(path);
    polls.current.set(
      path,
      setInterval(() => {
        void client.request("projects.inspect", { path }).then((inspection) => {
          if (inspection.kind === "gitMissing") return;
          stopPolling(path);
          void add(path);
        });
      }, GIT_POLL_MS),
    );
  };

  const watchClone = (terminalId: TerminalId, path: string, name: string, source: string) => {
    const session = openTerminalSession(client, terminalId);
    clones.current.set(path, session);
    let shown = "";
    session.subscribe(() => {
      const { loaded, running, exitCode, output } = session.state;
      if (!loaded) return;
      if (running) {
        const progress = cloneProgress(output);
        const key = `${progress.label}${progress.percent}`;
        if (key !== shown) put({ state: "cloning", path, name, progress });
        shown = key;
        return;
      }
      session.close();
      clones.current.delete(path);
      if (cancelled.current.delete(path)) drop(path);
      else if (exitCode === 0) void finishClone(path);
      else {
        const details = failureDetails(`git clone ${source}`, output);
        put({ state: "cloneFailed", path, name, source, reason: failureReason(output), details });
      }
    });
  };

  /** The daemon adds a finished clone; asking again shows the result, or what still needs a fix. */
  const finishClone = async (path: string) => {
    const entry = await add(path);
    if (entry.state === "problem" && entry.inspection.kind === "existing") drop(path);
  };

  const clone = async (source: string, parent: string): Promise<NewProjectRefusal | undefined> => {
    const started = await client.request("projects.clone", { source, parent });
    if (!started.ok) return started;
    put({ state: "cloning", path: started.path, name: started.name, progress: cloneProgress("") });
    watchClone(started.terminalId, started.path, started.name, source);
    return undefined;
  };

  const create = async (name: string, parent: string): Promise<NewProjectRefusal | undefined> => {
    const created = await client.request("projects.create", { name, parent });
    if (!created.ok) return created;
    const { project } = created;
    put({ state: "added", path: project.path, project, via: "folder" });
    return undefined;
  };

  return {
    entries,
    add,
    clone,
    create,
    installGit: (path: string) => void installGit(path),
    cancelClone: (path: string) => {
      cancelled.current.add(path);
      clones.current.get(path)?.stop();
    },
    dismiss: (path: string) => {
      stopPolling(path);
      drop(path);
    },
  };
}
