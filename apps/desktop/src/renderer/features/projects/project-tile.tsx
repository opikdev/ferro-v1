import { TILE_COLOURS, type TileColour } from "@ferro/protocol/projects";
import { cn } from "cn";
import type { CSSProperties } from "react";

/** Where each colour sits on the OKLCH wheel; the theme sets how light and vivid tiles are. */
const TILE_HUES: Record<Exclude<TileColour, "slate">, number> = {
  red: 25,
  orange: 50,
  amber: 75,
  yellow: 100,
  lime: 128,
  green: 150,
  teal: 180,
  cyan: 210,
  blue: 250,
  indigo: 275,
  violet: 300,
  pink: 345,
};

const hueOf = (colour: TileColour) => (colour === "slate" ? undefined : TILE_HUES[colour]);

/** Colours in wheel order, slate last, for a picker. */
export const TILES_BY_HUE: readonly TileColour[] = TILE_COLOURS.toSorted(
  (a, b) => (hueOf(a) ?? Infinity) - (hueOf(b) ?? Infinity),
);

export const TILE_NAMES: Record<TileColour, string> = {
  red: "Red",
  orange: "Orange",
  amber: "Amber",
  yellow: "Yellow",
  lime: "Lime",
  green: "Green",
  teal: "Teal",
  cyan: "Cyan",
  blue: "Blue",
  indigo: "Indigo",
  violet: "Violet",
  pink: "Pink",
  slate: "Slate",
};

/** The class and style that paint a tile, or a swatch, in a colour. */
export function tileLook(colour: TileColour): { className: string; style?: CSSProperties } {
  const hue = hueOf(colour);
  if (hue === undefined) return { className: "bg-muted text-subtle-foreground" };
  const style: CSSProperties & Record<"--tile-hue", number> = { "--tile-hue": hue };
  return { className: "tile", style };
}

interface ProjectTileProps {
  colour: TileColour;
  letters: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZES = {
  sm: "size-5 rounded text-2xs",
  md: "size-6 rounded-md text-2xs",
  lg: "size-10 rounded-lg text-base",
};

/** A project's square: its colour and one or two letters. */
export function ProjectTile({ colour, letters, size = "md", className }: ProjectTileProps) {
  const look = tileLook(colour);
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center font-medium",
        SIZES[size],
        look.className,
        className,
      )}
      style={look.style}
    >
      {letters}
    </span>
  );
}
