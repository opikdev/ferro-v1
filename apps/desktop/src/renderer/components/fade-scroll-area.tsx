import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import { cn } from "cn";
import type { ReactNode } from "react";

import { ScrollBar } from "@/components/ui/scroll-area.tsx";

interface FadeScrollAreaProps {
  children: ReactNode;
  className?: string;
  /** Classes for the scrolling viewport, such as a max height. */
  viewportClassName?: string;
}

/** Every scrolling region: a thin overlay scrollbar, and edges that fade only where more is hidden. */
export function FadeScrollArea({ children, className, viewportClassName }: FadeScrollAreaProps) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="fade-scroll-area"
      className={cn("relative min-h-0", className)}
    >
      <ScrollAreaPrimitive.Viewport
        className={cn(
          "size-full overscroll-contain rounded-[inherit] fade-scroll outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
          viewportClassName,
        )}
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      {/* Out of the way until the list is scrolled or pointed at, as macOS scrollbars are. */}
      <ScrollBar className="opacity-0 transition-opacity duration-base data-hovering:opacity-100 data-scrolling:opacity-100" />
    </ScrollAreaPrimitive.Root>
  );
}
