import type { Suggestion } from "@ferro/protocol/projects";
import { ArrowLeft01Icon, FolderAddIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { useEffect, useEffectEvent, useRef, useState, type DragEvent } from "react";

import ferroIcon from "@/assets/ferro-icon.png";
import { Button } from "@/components/ui/button.tsx";
import { droppedPath, pickFolder } from "@/lib/files.ts";
import { smoothCentering } from "@/lib/smooth-centering.ts";

import { useDaemon, useDaemonState, useDaemonStore } from "../../app/daemon-context.tsx";
import { AgentsCard } from "../agents/agents-card.tsx";
import { useAddProject } from "../projects/use-add-project.ts";
import { canContinue, type FirstRunStep, startLabel } from "./first-run-steps.ts";
import { ProjectsStep } from "./projects-step.tsx";
import { StepIndicator } from "./step-indicator.tsx";

interface FirstRunScreenProps {
  onStarted: () => void;
}

const isFileDrag = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/**
 * Two steps: an agent that can run, then any projects to add. Nothing moves on by itself, so
 * signing in to a second agent or ticking folders is never cut short.
 */
export function FirstRunScreen({ onStarted }: FirstRunScreenProps) {
  const client = useDaemon();
  const store = useDaemonStore();
  const { agents = [], projects = [] } = useDaemonState();
  const adding = useAddProject();
  const [suggestions, setSuggestions] = useState<readonly Suggestion[]>([]);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [step, setStep] = useState<FirstRunStep>("accounts");
  // Which way the last move went, so a step slides in from the side it comes from.
  const [backward, setBackward] = useState(false);
  // Set by a move, so the step that comes in takes focus and screen readers announce it.
  const moved = useRef(false);
  const go = (next: FirstRunStep) => {
    moved.current = true;
    setBackward(next === "accounts");
    setStep(next);
  };
  const [dropping, setDropping] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | undefined>();

  useEffect(() => {
    let current = true;
    client.request("projects.suggest", {}).then(
      (found) => {
        if (!current) return;
        // Nothing is ticked for the user: adding a project is their choice.
        setSuggestions(found);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [client]);

  const addedPaths = new Set(projects.map((project) => project.path));
  const tickedOpen = [...ticked].filter((path) => !addedPaths.has(path));
  const agentReady = canContinue(agents);

  const choose = async () => {
    if (step !== "projects") go("projects");
    const path = await pickFolder("add");
    if (path) await adding.add(path);
  };

  const begin = async () => {
    setStarting(true);
    setStartError(undefined);
    const results = await Promise.all(tickedOpen.map((path) => adding.add(path)));
    setTicked(new Set());
    if (results.some((result) => result.state !== "added")) {
      setStarting(false);
      return;
    }
    try {
      store.setSetup(await client.request("setup.finish", {}));
      onStarted();
    } catch (error) {
      setStartError(error instanceof Error ? error.message : String(error));
      setStarting(false);
    }
  };

  const forward = () => {
    if (step === "accounts") {
      if (agentReady) go("projects");
    } else if (!starting) void begin();
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey && !event.shiftKey && event.key.toLowerCase() === "o") {
      event.preventDefault();
      void choose();
    }
    // Only with nothing focused: a focused control keeps Enter for itself.
    if (event.key === "Enter" && !event.isComposing && document.activeElement === document.body) {
      event.preventDefault();
      forward();
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setDropping(false);
    if (step !== "projects") go("projects");
    for (const file of event.dataTransfer.files) {
      const path = droppedPath(file);
      if (path) void adding.add(path);
    }
  };

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(event) => {
        if (!isFileDrag(event)) return;
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDropping(false);
      }}
      onDrop={drop}
    >
      {/*
        Centred as one block, gliding when a step changes its height. Nothing here scrolls but a
        long list, which gives up height first, so the buttons stay under it.
      */}
      <div className="relative mx-auto flex min-h-0 w-[520px] max-w-full flex-1 flex-col justify-center px-6 py-8">
        <div ref={smoothCentering} className="flex min-h-0 flex-col">
          <header className="flex flex-col items-center gap-3 text-center">
            <img src={ferroIcon} alt="" className="size-12 short:size-10" />
            <h1 className="text-xl font-medium">Welcome to Ferro</h1>
          </header>

          <nav className="mt-5 mb-7 flex justify-center short:mt-4 short:mb-5" aria-label="Setup">
            <StepIndicator current={step} onStep={go} />
          </nav>

          <div
            key={step}
            ref={(node) => {
              if (node && moved.current) node.focus({ preventScroll: true });
            }}
            tabIndex={-1}
            className={cn(
              "flex min-h-0 animate-in flex-col duration-enter ease-out-quint outline-none fade-in motion-reduce:animate-none",
              backward ? "slide-in-from-left-6" : "slide-in-from-right-6",
            )}
          >
            {step === "accounts" ? (
              <section aria-label="AI accounts" className="flex min-h-0 flex-col gap-3">
                <p className="text-center text-sm text-muted-foreground">
                  Connect at least one AI account.
                </p>
                <AgentsCard agents={agents} brief />
              </section>
            ) : (
              <ProjectsStep
                projects={projects}
                suggestions={suggestions}
                ticked={ticked}
                adding={adding}
                onToggle={(path, on) =>
                  setTicked((current) => {
                    const next = new Set(current);
                    if (on) next.add(path);
                    else next.delete(path);
                    return next;
                  })
                }
                onChoose={() => void choose()}
                onRemove={(project) =>
                  void client.request("projects.remove", { projectId: project.id }).catch(() => {})
                }
              />
            )}
          </div>

          {/* The step's one way forward, right under what it moves on from. */}
          <footer className="flex shrink-0 flex-col items-center gap-2 pt-6">
            <div className="flex items-center gap-2">
              {step === "projects" && (
                <Button variant="ghost" onClick={() => go("accounts")}>
                  <HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" />
                  Back
                </Button>
              )}
              {step === "accounts" ? (
                <Button className="px-5" disabled={!agentReady} onClick={() => go("projects")}>
                  Continue
                </Button>
              ) : (
                <Button className="px-5" disabled={starting} onClick={() => void begin()}>
                  {startLabel(tickedOpen.length)}
                </Button>
              )}
            </div>
            <output
              className={cn(
                "min-h-4 text-xs",
                startError ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {step === "accounts"
                ? !agentReady && "Connect one AI account to continue"
                : startError}
            </output>
          </footer>
        </div>
      </div>

      {dropping && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-2 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/80"
        >
          <span className="flex items-center gap-2 text-base font-medium">
            <HugeiconsIcon icon={FolderAddIcon} className="size-5" />
            Drop to add the project
          </span>
        </div>
      )}
    </div>
  );
}
