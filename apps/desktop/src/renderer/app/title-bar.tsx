/**
 * The window has no native title bar, so this strip is what drags it. It must come before any
 * window controls in the DOM: a drag region painted later swallows their clicks.
 */
export function TitleBar() {
  return <div className="h-10 shrink-0 pl-(--lights-width) [-webkit-app-region:drag]" />;
}
