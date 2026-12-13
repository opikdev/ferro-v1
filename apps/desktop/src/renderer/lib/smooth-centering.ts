/**
 * For a block centred in its parent: when the block's own height changes, the flexbox re-centres
 * it at once, which reads as a jump. This glides it from where it was to where it now sits,
 * with the theme's layout timing. A parent resize (the window) moves it without animation.
 */
export function smoothCentering(node: HTMLElement | null): (() => void) | undefined {
  const parent = node?.parentElement;
  if (!node || !parent) return undefined;
  let top = node.offsetTop;
  let room = parent.clientHeight;

  const observer = new ResizeObserver(() => {
    const nextTop = node.offsetTop;
    const nextRoom = parent.clientHeight;
    // A glide in progress counts too, so a second change carries on from where the eye is.
    const shown = top + new DOMMatrixReadOnly(getComputedStyle(node).transform).m42;
    const shift = shown - nextTop;
    const moved = nextRoom === room && Math.abs(shift) >= 1;
    top = nextTop;
    room = nextRoom;
    if (!moved || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const running of node.getAnimations()) running.cancel();
    const theme = getComputedStyle(document.documentElement);
    node.animate([{ transform: `translateY(${shift}px)` }, { transform: "none" }], {
      duration: Number.parseFloat(theme.getPropertyValue("--duration-layout")),
      easing: theme.getPropertyValue("--ease-out-quint"),
    });
  });
  observer.observe(node);
  observer.observe(parent);
  return () => observer.disconnect();
}
