/**
 * A collapsible panel that opens and closes by animating its height and fading, in step with
 * Base UI's measured panel height. Every reveal in the app moves the same way.
 */
export const REVEAL_PANEL =
  "h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-layout ease-out-quint data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-none";
