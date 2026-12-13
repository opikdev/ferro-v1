import { ArrowLeft01Icon, Folder01Icon, ComputerTerminal01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { useEffect, useEffectEvent } from "react";

import { FadeScrollArea } from "@/components/fade-scroll-area.tsx";
import { Button } from "@/components/ui/button.tsx";

import { AccountsPage } from "./accounts-page.tsx";
import { ProjectsPage } from "./projects-page.tsx";

export type SettingsPage = "accounts" | "projects";

const PAGES = [
  { id: "accounts", label: "AI accounts", icon: ComputerTerminal01Icon },
  { id: "projects", label: "Projects", icon: Folder01Icon },
] as const;

interface SettingsScreenProps {
  page: SettingsPage;
  onPageChange: (page: SettingsPage) => void;
  onClose: () => void;
}

/** Settings fills the window: pages on the left, the chosen page on the right; Escape leaves. */
export function SettingsScreen({ page, onPageChange, onClose }: SettingsScreenProps) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key === "Escape" &&
      !event.defaultPrevented &&
      document.querySelector("[role=dialog]") === null
    ) {
      onClose();
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex min-h-0 flex-1">
      <nav
        aria-label="Settings"
        className="flex w-52 shrink-0 flex-col gap-1 border-r bg-sidebar p-3"
      >
        <Button
          variant="ghost"

          className="mb-3 justify-start text-muted-foreground"
          onClick={onClose}
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" />
          Back to Ferro
        </Button>
        {PAGES.map((each) => (
          <Button
            key={each.id}
            variant="ghost"

            aria-current={page === each.id ? "page" : undefined}
            className={cn(
              "justify-start",
              page === each.id && "bg-sidebar-accent text-sidebar-accent-foreground",
            )}
            onClick={() => onPageChange(each.id)}
          >
            <HugeiconsIcon icon={each.icon} data-icon="inline-start" />
            {each.label}
          </Button>
        ))}
      </nav>
      <FadeScrollArea className="min-w-0 flex-1">
        {page === "accounts" ? <AccountsPage /> : <ProjectsPage />}
      </FadeScrollArea>
    </div>
  );
}
