import type { ReactNode } from "react";

/**
 * The window has no native title bar, so this strip is what drags it. It must come before any
 * window controls in the DOM: a drag region painted later swallows their clicks. Both sides
 * reserve the traffic lights' width, so centred content sits in the middle of the window.
 */
export function TitleBar({ children }: { children?: ReactNode }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-center px-(--lights-width) [-webkit-app-region:drag]">
      {children}
    </div>
  );
}
