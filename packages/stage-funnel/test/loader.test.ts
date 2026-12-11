import { describe, expect, it, vi } from 'vitest';

describe('loader', () => {
  it('resolves false without a DOM', async () => {
    vi.stubGlobal('customElements', undefined);
    const { loadA11yStageFunnel } = await import('../src/loader.js');
    await expect(loadA11yStageFunnel()).resolves.toBe(false);
    vi.unstubAllGlobals();
  });
});
