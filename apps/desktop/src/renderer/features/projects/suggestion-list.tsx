import { tileLetters, type Suggestion } from "@ferro/protocol/projects";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { useId, useRef, useState } from "react";

import { FadeScrollArea } from "@/components/fade-scroll-area.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Input } from "@/components/ui/input.tsx";
import { CARD_ROW, PAGE_FIELD } from "@/lib/surfaces.ts";

import { shortPath, usedLine } from "./project-copy.ts";
import { ProjectTile } from "./project-tile.tsx";
import { colourFor } from "./tile-colours.ts";

/** Below this many, the list is read at a glance and a search only gets in the way. */
const SEARCH_FROM = 6;
/** Rows a short window still shows before the list gives up height to the buttons. */
const ROWS_KEPT = 2;

interface SuggestionListProps {
  suggestions: readonly Suggestion[];
  ticked: ReadonlySet<string>;
  onToggle: (path: string, ticked: boolean) => void;
}

const matches = (suggestion: Suggestion, query: string) => {
  const needle = query.trim().toLowerCase();
  return (
    suggestion.name.toLowerCase().includes(needle) || suggestion.path.toLowerCase().includes(needle)
  );
};

const detectedLine = (count: number) =>
  `Detected ${count} recent ${count === 1 ? "project" : "projects"}`;

/** Projects the user worked in lately, found on this Mac, to tick and add in one go. */
export function SuggestionList({ suggestions, ticked, onToggle }: SuggestionListProps) {
  const headingId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  // While searching, the list holds its height, so the centred screen doesn't move under the field.
  const [heldHeight, setHeldHeight] = useState<number | undefined>();
  const shown = suggestions.filter((suggestion) => matches(suggestion, query));
  const allTicked = shown.every((suggestion) => ticked.has(suggestion.path));

  const search = (next: string) => {
    if (next && heldHeight === undefined) setHeldHeight(listRef.current?.offsetHeight);
    if (!next) setHeldHeight(undefined);
    setQuery(next);
  };

  return (
    <section aria-labelledby={headingId} className="flex min-h-0 flex-col gap-2 pt-3">
      <div className="flex min-h-8 items-center justify-between gap-3 pl-1">
        <div className="flex items-center gap-2">
          <h2 id={headingId} className="text-xs text-muted-foreground">
            {detectedLine(suggestions.length)}
          </h2>
          {shown.length > 1 && (
            <Button
              variant="ghost"
              size="xs"
              className="text-foreground"
              onClick={() => {
                for (const suggestion of shown) onToggle(suggestion.path, !allTicked);
              }}
            >
              {allTicked ? "Deselect all" : "Select all"}
            </Button>
          )}
        </div>
        {suggestions.length >= SEARCH_FROM && (
          <div className="relative w-48">
            <HugeiconsIcon
              icon={Search01Icon}
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => search(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.stopPropagation();
                  search("");
                }
              }}
              placeholder="Search"
              aria-label="Search detected projects"
              autoComplete="off"
              spellCheck={false}
              className={cn(
                PAGE_FIELD,
                "h-8 pr-8 pl-8 [&::-webkit-search-cancel-button]:appearance-none",
              )}
            />
            {query && (
              <Button
                variant="ghost"
                size="icon-xs"
                className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
                onClick={() => search("")}
                aria-label="Clear search"
              >
                <HugeiconsIcon icon={Cancel01Icon} />
              </Button>
            )}
          </div>
        )}
      </div>
      <div
        ref={listRef}
        className={cn("flex min-h-0 flex-col", shown.length > ROWS_KEPT && "min-h-32")}
        style={heldHeight === undefined ? undefined : { height: heldHeight }}
      >
        <FadeScrollArea className="flex min-h-0 flex-col" viewportClassName="h-auto min-h-0">
          {shown.length > 0 ? (
            <ul aria-labelledby={headingId} className="flex flex-col gap-cards">
              {shown.map((suggestion) => (
                <SuggestionRow
                  key={suggestion.path}
                  suggestion={suggestion}
                  ticked={ticked.has(suggestion.path)}
                  onToggle={(on) => onToggle(suggestion.path, on)}
                />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No projects match “{query.trim()}”.
            </p>
          )}
        </FadeScrollArea>
      </div>
    </section>
  );
}

function SuggestionRow({
  suggestion,
  ticked,
  onToggle,
}: {
  suggestion: Suggestion;
  ticked: boolean;
  onToggle: (ticked: boolean) => void;
}) {
  const id = `suggestion-${suggestion.path}`;
  return (
    <li>
      <label
        htmlFor={id}
        className={cn(
          CARD_ROW,
          "flex cursor-default items-center gap-3 transition-colors duration-fast hover:bg-surface-hover",
        )}
      >
        <Checkbox
          id={id}
          checked={ticked}
          onCheckedChange={onToggle}
          className="bg-surface-control"
        />
        <ProjectTile colour={colourFor(suggestion.name)} letters={tileLetters(suggestion.name)} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm">{suggestion.name}</span>
          <span className="truncate text-xs text-muted-foreground" title={suggestion.path}>
            {shortPath(suggestion.path)}
          </span>
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {usedLine(suggestion.lastUsedAt)}
        </span>
      </label>
    </li>
  );
}
