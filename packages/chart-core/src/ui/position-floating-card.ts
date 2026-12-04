/** Position a detail card beside its active hover or focus anchor.
 * Charts can opt into an in-flow fallback or size the overlay to the available space.
 */
export function positionFloatingCard(card: HTMLElement, anchor: DOMRect, preferredSide: 'above' | 'below' = 'below', inFlowClass?: string): void {
  card.classList.remove('above');
  if (inFlowClass) card.classList.remove(inFlowClass);
  for (const property of ['left', 'right', 'top', 'bottom', 'inset-inline-start', 'inset-inline-end', 'inset-block-start', 'inset-block-end']) card.style.removeProperty(property);
  // The stylesheet decides the compact layout (viewport or container query); a static card stays in flow.
  if (getComputedStyle(card).position === 'static') return;

  const gap = 8;
  const size = card.getBoundingClientRect();
  const below = Math.max(0, Math.min(window.innerHeight - 2 * gap, window.innerHeight - anchor.bottom - gap));
  const above = Math.max(0, Math.min(window.innerHeight - 2 * gap, anchor.top - gap));
  const naturalHeight = Math.max(size.height, card.scrollHeight + card.offsetHeight - card.clientHeight);
  const fits = naturalHeight <= below || naturalHeight <= above;
  if (!fits && inFlowClass) {
    card.classList.add(inFlowClass);
    return;
  }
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
  if (!inFlowClass) card.style.maxHeight = `${placeAbove ? above : below}px`;
  const height = card.getBoundingClientRect().height;
  const anchorTop = placeAbove ? anchor.top - gap - height : anchor.bottom + gap;
  const top = inFlowClass ? anchorTop : Math.max(gap, Math.min(anchorTop, window.innerHeight - gap - height));
  card.style.insetInlineStart = 'auto';
  card.style.insetInlineEnd = 'auto';
  card.style.insetBlockStart = 'auto';
  card.style.insetBlockEnd = 'auto';
  card.style.right = 'auto';
  card.style.bottom = 'auto';
  card.style.left = `${left - bounds.left - parent.clientLeft + parent.scrollLeft}px`;
  card.style.top = `${top - bounds.top - parent.clientTop + parent.scrollTop}px`;
}
