import { Spinner } from "@/components/spinner.tsx";

/** Before the first connection. A quick start shows only the window's ground. */
export function StartingScreen() {
  return (
    <div className="flex flex-1 reveal-late items-center justify-center gap-2 text-muted-foreground">
      <Spinner />
      <output>Starting Ferro</output>
    </div>
  );
}
