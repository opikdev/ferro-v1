/** A secondary button's fill on a flat card, which the usual secondary fill would vanish into. */
export const ON_CARD = "bg-surface-control hover:bg-surface-control-hover";

/** One flat card in a list: the shape every row in setup and Settings shares. */
export const CARD_ROW = "rounded-xl bg-surface px-3.5 py-2.5";

/** A borderless filled text field; focus adds a hairline, not a glow. The fill comes from where it sits. */
const FLAT_FIELD =
  "border-transparent shadow-none transition-[box-shadow] duration-fast focus-visible:border-transparent focus-visible:ring-1 focus-visible:ring-foreground/20 focus-visible:ring-inset aria-invalid:border-transparent aria-invalid:ring-1 aria-invalid:ring-destructive/60 aria-invalid:ring-inset";

/** A field on a dialog. */
export const DIALOG_FIELD = `${FLAT_FIELD} bg-field px-3 dark:bg-field`;

/** A field straight on the page, such as a search above a list. */
export const PAGE_FIELD = `${FLAT_FIELD} bg-surface dark:bg-surface`;

/** A field on a card. */
export const CARD_FIELD = `${FLAT_FIELD} bg-surface-control dark:bg-surface-control`;

/** A dialog that sits on the dimmed screen by its fill alone, with no outline. */
export const FLAT_DIALOG = "ring-0";
