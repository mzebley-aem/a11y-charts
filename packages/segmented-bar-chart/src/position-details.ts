import { positionFloatingCard } from '../../chart-core/src/ui/position-floating-card.js';

export function positionSegmentDetails(card: HTMLElement, anchor: DOMRect, preferredSide: 'above' | 'below'): void {
  positionFloatingCard(card, anchor, preferredSide);
  card.tabIndex = card.scrollHeight > card.clientHeight ? 0 : -1;
}
