export * from './core.js';
export { A11yStageFunnelElement, type A11yStageFunnelTheme, type A11yStageFunnelStageChangeDetail } from './element.js';
import { A11yStageFunnelElement } from './element.js';
export const A11Y_STAGE_FUNNEL_TAG_NAME = 'a11y-stage-funnel';
export function defineA11yStageFunnel(): void {
  if (!customElements.get(A11Y_STAGE_FUNNEL_TAG_NAME)) customElements.define(A11Y_STAGE_FUNNEL_TAG_NAME, A11yStageFunnelElement);
}
