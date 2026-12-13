import { TILE_COLOURS, TILE_LETTERS_MAX, type TileColour } from "@ferro/protocol/projects";

/** The colour fewest projects have, earliest in the palette on a tie, so neighbours differ. */
export function leastUsedColour(used: readonly TileColour[]): TileColour {
  const counts = new Map(TILE_COLOURS.map((colour) => [colour, 0]));
  for (const colour of used) counts.set(colour, (counts.get(colour) ?? 0) + 1);
  const [first] = TILE_COLOURS;
  return TILE_COLOURS.reduce(
    (best, colour) => ((counts.get(colour) ?? 0) < (counts.get(best) ?? 0) ? colour : best),
    first,
  );
}

const WORD_BREAKS = /[\s._-]+|(?<=[a-z])(?=[A-Z])/;

/** Initials of the first words, `my-app` → MA, or the first letter of a single word. */
export function tileLetters(name: string): string {
  const words = name.split(WORD_BREAKS).filter(Boolean);
  const letters = words.length > 1 ? words.map((word) => word.charAt(0)).join("") : name.charAt(0);
  return (letters || "?").slice(0, TILE_LETTERS_MAX).toUpperCase();
}
