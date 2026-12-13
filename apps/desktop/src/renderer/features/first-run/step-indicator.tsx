import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { Fragment } from "react";

import { FIRST_RUN_STEPS, type FirstRunStep } from "./first-run-steps.ts";

const STEP = "flex items-center gap-2 rounded-full text-xs transition-colors duration-base";
const MARK = "flex size-4 shrink-0 items-center justify-center rounded-full";

interface StepIndicatorProps {
  current: FirstRunStep;
  /** Steps done can be gone back to. */
  onStep: (step: FirstRunStep) => void;
}

/** Setup's steps on one quiet line: a dot for each, the current one in the accent. */
export function StepIndicator({ current, onStep }: StepIndicatorProps) {
  const at = FIRST_RUN_STEPS.findIndex((step) => step.id === current);
  return (
    <ol aria-label="Setup steps" className="flex items-center gap-3">
      {FIRST_RUN_STEPS.map((step, index) => {
        const done = index < at;
        const active = index === at;
        return (
          <Fragment key={step.id}>
            {index > 0 && <li aria-hidden className="h-px w-8 bg-border" />}
            <li aria-current={active ? "step" : undefined}>
              {done ? (
                <button
                  type="button"
                  onClick={() => onStep(step.id)}
                  className={cn(
                    STEP,
                    "text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-4 focus-visible:ring-offset-background",
                  )}
                >
                  <span className={cn(MARK, "bg-primary/20 text-progress")}>
                    <HugeiconsIcon icon={Tick02Icon} className="size-3" strokeWidth={2.5} />
                  </span>
                  {step.label}
                  <span className="sr-only">, done. Go back</span>
                </button>
              ) : (
                <span
                  className={cn(
                    STEP,
                    active ? "font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  <span className={MARK}>
                    <span
                      className={cn(
                        "rounded-full transition-all duration-base",
                        active
                          ? "size-2 bg-primary ring-4 ring-primary/30"
                          : "size-1.5 bg-muted-foreground/50",
                      )}
                    />
                  </span>
                  {step.label}
                </span>
              )}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
