import { TILE_COLOURS, type TileColour } from "@ferro/protocol/projects";

/** Colours a folder can take before it's added; slate is left out, as it reads as no colour. */
const PICKABLE = TILE_COLOURS.filter((colour) => colour !== "slate");
const HASH_MULTIPLIER = 31;

/** A colour that looks picked at random but stays the same for a name across renders. */
export function colourFor(name: string): TileColour {
  let hash = 0;
  for (const char of name) hash = (hash * HASH_MULTIPLIER + (char.codePointAt(0) ?? 0)) >>> 0;
  return PICKABLE[hash % PICKABLE.length] ?? TILE_COLOURS[0];
}
