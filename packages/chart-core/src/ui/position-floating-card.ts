/** Anchor a detail overlay and keep long content scrollable within the viewport. */
export function positionFloatingCard(card: HTMLElement, anchor: DOMRect, preferredSide: 'above' | 'below' = 'below'): void {
  for (const property of ['left', 'right', 'top', 'bottom', 'inset-inline-start', 'inset-inline-end', 'inset-block-start', 'inset-block-end']) card.style.removeProperty(property);

  const gap = 8;
  const size = card.getBoundingClientRect();
  const below = Math.max(0, Math.min(window.innerHeight - 2 * gap, window.innerHeight - anchor.bottom - gap));
  const above = Math.max(0, Math.min(window.innerHeight - 2 * gap, anchor.top - gap));
  const naturalHeight = Math.max(size.height, card.scrollHeight + card.offsetHeight - card.clientHeight);
  const fits = naturalHeight <= below || naturalHeight <= above;
  const parent = card.offsetParent as HTMLElement | null;
  if (!parent) return;
  const bounds = parent.getBoundingClientRect();
  // Stay within both the containing row/legend and the viewport.
  const minimumLeft = Math.max(gap, bounds.left);
  const maximumLeft = Math.max(minimumLeft, Math.min(window.innerWidth - gap, bounds.right) - size.width);
  const left = Math.max(minimumLeft, Math.min(anchor.left, maximumLeft));
  const placeAbove = fits
    ? naturalHeight <= above && (preferredSide === 'above' || naturalHeight > below)
    : above > below;
  card.style.maxHeight = `${placeAbove ? above : below}px`;
  const height = card.getBoundingClientRect().height;
  const anchorTop = placeAbove ? anchor.top - gap - height : anchor.bottom + gap;
  const top = Math.max(gap, Math.min(anchorTop, window.innerHeight - gap - height));
  card.style.insetInlineStart = 'auto';
  card.style.insetInlineEnd = 'auto';
  card.style.insetBlockStart = 'auto';
  card.style.insetBlockEnd = 'auto';
  card.style.right = 'auto';
  card.style.bottom = 'auto';
  // Clamp in CSS as well, so the card stays inside its container between a
  // layout change (such as a narrower viewport) and the next reposition.
  // Without it, a stale offset can widen the page and cause horizontal scrolling.
  const offset = left - bounds.left - parent.clientLeft + parent.scrollLeft;
  card.style.left = `max(0px, min(${offset}px, 100% - ${size.width}px))`;
  card.style.top = `${top - bounds.top - parent.clientTop + parent.scrollTop}px`;
  card.tabIndex = card.scrollHeight > card.clientHeight ? 0 : -1;
}
