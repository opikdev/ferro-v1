import { Spinner } from "@/components/spinner.tsx";

/** Sits in the title bar so the last screen stays in view; a quick blip shows nothing. */
export function ReconnectingNotice() {
  return (
    <output className="flex reveal-late items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-2xs text-muted-foreground">
      <Spinner className="size-3" />
      Reconnecting
    </output>
  );
}
