import { expect, test, type Page } from '@playwright/test';

/** Bounds, in CSS pixels, of everything drawn in one color on the chart canvas. */
async function drawnIn(page: Page, [red, green, blue]: [number, number, number], within = { top: 0, bottom: 10_000 }) {
  return page.locator('a11y-target-line-chart canvas').first().evaluate((node, { color, within }) => {
    const canvas = node as HTMLCanvasElement;
    const scale = canvas.width / canvas.clientWidth;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let left = Infinity, right = -1, top = Infinity, bottom = -1;
    for (let index = 0; index < data.length; index += 4) {
      if (color.some((channel, offset) => Math.abs(data[index + offset]! - channel) > 40)) continue;
      const x = (index / 4) % canvas.width / scale;
      const y = Math.floor(index / 4 / canvas.width) / scale;
      if (y < within.top || y > within.bottom) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return right < 0 ? null : { left, right, top, bottom };
  }, { color: [red, green, blue], within });
}

test('the baseline label is drawn, clears the lines, and moves back when a line is hidden', async ({ page }) => {
  await page.goto('/packages/target-line-chart/browser-tests/fixture.html');
  await page.waitForFunction(() => customElements.get('a11y-target-line-chart'));
  await page.evaluate(() => {
    const chart = document.createElement('a11y-target-line-chart');
    Object.assign(chart, {
      chartTitle: 'Falling rate',
      baseline: { x: '2022', value: 50 },
      config: { respectReducedMotion: true },
      theme: { baselineLabelColor: '#ff00ff', baselineColor: '#ff0000', actualColor: '#00aa00' },
      data: [
        { x: '2022', actual: 50, target: 90 },
        { x: '2023', actual: 10, target: 90 },
        { x: '2024', actual: 10, target: 90 }
      ]
    });
    document.querySelector('#fixture')!.append(chart);
  });
  const label = () => drawnIn(page, [255, 0, 255]);
  const plot = { top: 54, bottom: 10_000 };
  await expect.poll(label).not.toBeNull();
  await page.waitForTimeout(900);

  // The result falls away below the baseline, so the label sits above it.
  const baseline = (await drawnIn(page, [255, 0, 0], plot))!;
  const middle = (baseline.top + baseline.bottom) / 2;
  expect((await label())!.bottom).toBeLessThan(middle);

  const swatch = (await drawnIn(page, [0, 170, 0], { top: 0, bottom: 40 }))!;
  await page.locator('a11y-target-line-chart canvas').first().click({
    position: { x: (swatch.left + swatch.right) / 2, y: (swatch.top + swatch.bottom) / 2 }, force: true
  });
  await expect.poll(async () => (await label())?.top ?? 0).toBeGreaterThan(middle);
});
