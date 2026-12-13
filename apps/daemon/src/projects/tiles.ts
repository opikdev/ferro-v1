import { TILE_COLOURS, type TileColour } from "@ferro/protocol/projects";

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
