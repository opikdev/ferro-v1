import { plainText } from "../terminal/plain-text.ts";

export interface CloneProgress {
  label: string;
  /** Of the whole clone, 0 to 100; undefined until git starts counting. */
  percent?: number;
}

/** Git's phases, each given its share of the whole bar. */
const PHASES: readonly { pattern: RegExp; label: string; from: number; to: number }[] = [
  { pattern: /Receiving objects:\s+(\d+)%/g, label: "Downloading", from: 0, to: 85 },
  { pattern: /Resolving deltas:\s+(\d+)%/g, label: "Unpacking", from: 85, to: 95 },
  { pattern: /Updating files:\s+(\d+)%/g, label: "Checking out", from: 95, to: 100 },
];

const PERCENT = 100;

/** How far a clone has got, from what git printed: its last phase and that phase's percent. */
export function cloneProgress(output: string): CloneProgress {
  const text = plainText(output);
  for (const phase of PHASES.toReversed()) {
    const last = [...text.matchAll(phase.pattern)].at(-1)?.[1];
    if (last === undefined) continue;
    const share = (Number(last) / PERCENT) * (phase.to - phase.from);
    return { label: phase.label, percent: Math.round(phase.from + share) };
  }
  return { label: "Connecting" };
}
