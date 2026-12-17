import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
const require = createRequire(import.meta.url);
const pages = ['spp-apr-part-b.html', 'spp-apr-part-c.html'];

test('report switches measures, preserves share state, and shows history and planned targets', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/spp-apr-part-b.html');
  await expect(page.locator('#indicator-title')).toHaveText('Indicator 2: Drop Out');
  await expect(page.locator('.quick-summary')).toContainText('7.72%');
  // One measure: nothing to choose between, so no measure buttons.
  await expect(page.locator('#chooser')).toBeHidden();
  await page.getByRole('link', { name: 'Indicator 6 Preschool Environments' }).click();
  await expect(page.locator('#measure-nav')).toBeVisible();
  await page.locator('[data-measure="6B"]').click();
  await expect(page.locator('[data-measure="6B"]')).toHaveText(
    'Separate class, school or residential facility',
  );
  await expect(page.locator('.quick-summary')).toContainText('18.29%');
  await expect(page.locator('.outcomes .outcome')).toHaveText([
    'Target not met',
    'No slippage',
  ]);
  await expect(page.locator('.quick-summary')).toContainText(
    '7.91 percentage points above the baseline',
  );
  await expect(page.locator('.view-description')).toContainText(
    'Targets after FFY 2023 are planned',
  );
  await expect(page.locator('#trend-chart a11y-target-line-chart')).toHaveJSProperty(
    'data',
    [
      { x: '2019', actual: 20.21, target: 20.21 },
      { x: '2020', actual: 21.71, target: 19.73 },
      { x: '2021', actual: 21.67, target: 19.25 },
      { x: '2022', actual: 27.58, target: 18.77 },
      { x: '2023', actual: 28.12, target: 18.29 },
      { x: '2024', actual: null, target: 17.81 },
      { x: '2025', actual: null, target: 17.31 },
    ],
  );
  // Both charts show together, and follow the same measure.
  await expect(page.locator('#rate-chart')).toContainText('28.12%');
  await expect(page.locator('.rate-count')).toContainText('2,881 of 10,244');
  await expect(page.locator('#showing')).toHaveText(
    '6B · Separate class, school or residential facility · Ages 3–5',
  );
  await page.locator('.past-results summary').click();
  await expect(
    page.locator('.past-results').getByRole('row', { name: /^2022/ }),
  ).toHaveText('202227.58%18.77%Target not met');
  await page.locator('[data-measure="6A"]').click();
  // An open section stays open, with the new measure's rows.
  await expect(
    page.locator('.past-results').getByRole('row', { name: /^2022/ }),
  ).toContainText('17.89%');
  await expect(page.locator('#measure-content')).not.toContainText('6B');
  await page.locator('[data-measure="6B"]').click();
  await page.locator('.display-settings summary').click();
  await page.locator('#labels').check();
  const sharedURL = page.url();
  await page.goto(sharedURL);
  await expect(page.locator('[data-measure="6B"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('#labels')).toBeChecked();
  await page.locator('#source-notes summary').click();
  await expect(page.locator('#source-list')).toContainText(
    'The 6C baseline year is 2020',
  );
  await expect(page.locator('#population-note')).toContainText('4,981');
  expect(errors).toEqual([]);
});

test('report remains within the viewport and chart dialogs work with a keyboard', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html');
  const data = page
    .locator('#trend-chart')
    .getByRole('button', { name: 'Data', exact: true });
  await page
    .getByRole('button', { name: 'Restore full Y-axis', exact: true })
    .click();
  await expect(page).toHaveURL(/zoom=false/);
  await expect(page.locator('#zoom')).not.toBeChecked();
  await data.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(data).toBeFocused();
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const id of ['2', '5', '6']) {
      await page.locator(`#indicator-nav a[href="?indicator=${id}"]`).click();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
    }
  }
});

test('skip link moves focus; Back and Forward restore report choices', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html');
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#report-main')).toBeFocused();
  await page.getByRole('link', { name: 'Indicator 6 Preschool Environments' }).click();
  await page.locator('[data-measure="6B"]').click();
  await expect(page.locator('#report-status')).toContainText('Showing 6B');
  await page.goBack();
  await expect(page.locator('[data-measure="6A"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goForward();
  await expect(page.locator('[data-measure="6B"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('comparison data and explanation describe independent rates', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6B&zoom=false');
  const stage = page.locator('#rate-chart');
  await stage.getByRole('button', { name: 'Glossary', exact: true }).click();
  await expect(stage).toContainText('2,881 divided by 10,244');
  await stage.getByRole('button', { name: 'Explain', exact: true }).click();
  await expect(stage).toContainText('percentage scale from 0% to 100%');
  await expect(stage).toContainText('The target was not met.');
  await expect(stage).not.toContainText('The total is Unavailable');
  await expect(stage).not.toContainText('Count:');
  await stage
    .getByRole('button', { name: 'Data', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('columnheader')).toHaveText([
    'Reporting period',
    'Rate',
  ]);
  await expect.poll(() => dialog.innerText()).not.toContain('Unavailable');
  await page.keyboard.press('Escape');
  await expect(
    stage.getByRole('button', { name: 'Data', exact: true }),
  ).toBeFocused();
});

test('trend controls retain keyboard focus, expose series choices and preserve view links', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html?indicator=5&measure=5A');
  await page.locator('.display-settings summary').click();
  await page.locator('#actual').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('#actual')).toBeFocused();
  await expect(page.locator('#actual')).not.toBeChecked();
  await page.locator('#target').uncheck();
  await expect(page.locator('#series-status')).toBeVisible();
  await expect(page).toHaveURL(/actual=false/);
  await page.reload();
  await page.locator('.display-settings summary').click();
  await expect(page.locator('#actual')).not.toBeChecked();
  await expect(page.locator('#target')).not.toBeChecked();
  await page.locator('#actual').check();
  await expect(page.locator('#series-status')).toBeHidden();
});

test('text-spacing and reflow keep the report and open data dialogs contained', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html?indicator=5&measure=5A');
  await page.setViewportSize({ width: 320, height: 900 });
  await page.locator('.display-settings summary').click();
  await page.addStyleTag({
    content:
      '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }',
  });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);
  await page
    .locator('#trend-chart')
    .getByRole('button', { name: 'Data', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);
  await page.keyboard.press('Escape');
});

test('the current measure can be shared from inside the panel', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6B&zoom=false');
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole('button', { name: 'Copy link to this measure', exact: true })
    .click();
  await expect(page.locator('#measure-share-status')).toContainText(
    'Link copied',
  );
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('measure=6B');
  expect(copied).toContain('zoom=false');
});

test('targets set by age give each age its own result, slippage and link', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6B');
  await expect(page.locator('#age-panel')).toBeHidden();
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6B&setup=by-age');
  await expect(page.locator('#report-context')).toContainText(
    'Minnesota · IDEA Part B · FFY 2024',
  );
  // An age is always chosen.
  await expect(page.locator('#showing')).toContainText('Age 3');
  await expect(page.locator('.quick-summary')).toContainText('31.95%');
  await expect(page.locator('.quick-summary')).toContainText('28.80%');
  await expect(page.locator('.outcomes')).toContainText('Slippage');
  await page.locator('.slippage summary').click();
  await expect(page.locator('.slippage blockquote')).toContainText(
    'increased by 103 students',
  );
  // The age is kept when the measure changes.
  await page.locator('#age-nav [data-age="4"]').click();
  await page.locator('[data-measure="6A"]').click();
  await expect(page.locator('#showing')).toHaveText(
    '6A · Regular early childhood program · Age 4',
  );
  await page.goBack();
  await page.goBack();
  await page.locator('#age-nav [data-age="5"]').click();
  await expect(page.locator('#age-nav [data-age="5"]')).toBeFocused();
  await expect(page.locator('#report-status')).toContainText(
    'Showing 6B, age 5',
  );
  await expect(page.locator('.quick-summary')).toContainText('12.16%');
  await expect(page.locator('.outcomes')).toContainText('No slippage');
  await expect(page.locator('.slippage')).toHaveCount(0);
  await expect(page.locator('#population-description')).toContainText(
    '3,018 preschool children with IEPs age 5',
  );
  await page.reload();
  await expect(page.locator('.quick-summary')).toContainText('12.16%');
  await page.goBack();
  await expect(page.locator('.quick-summary')).toContainText('31.95%');
  await page.goBack();
  await expect(page.locator('#report-context')).toContainText('Example State');
});

test('an inclusive target filters only the category chart by age', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6A');
  const summary = await page.locator('.quick-summary').innerText();
  await page.locator('#population-age-nav [data-age="3"]').click();
  await expect(page.locator('#population-age-nav [data-age="3"]')).toBeFocused();
  await expect(page.locator('#population-description')).toContainText('2,814');
  await expect(page.locator('#population-chart')).toHaveJSProperty('total', 2814);
  expect(await page.locator('.quick-summary').innerText()).toBe(summary);
  await page.getByRole('link', { name: 'Indicator 5 Education Environments' }).click();
  await expect(page.locator('#population-age')).toBeHidden();
  await expect(page).not.toHaveURL(/setup=|age=/);
});

test('a target range is judged and described as a range everywhere', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6C&setup=range');
  await expect(page.locator('[data-measure="6C"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.quick-summary')).toContainText(
    'within the 0.10%–0.50% target range',
  );
  await expect(page.locator('.rate-difference')).toHaveText(
    'Within the target range.',
  );
  await expect(page.locator('.direction')).toHaveText(
    'Within the range is the goal',
  );
  const stage = page.locator('#rate-chart');
  await page
    .locator('#trend-chart')
    .getByRole('button', { name: 'Data', exact: true })
    .click();
  // 2021 was below the low end, so it missed the range.
  await expect(
    page.getByRole('dialog').getByRole('row', { name: /^2021/ }),
  ).toContainText('Target not met');
  await page.keyboard.press('Escape');
  await expect(stage.locator('a11y-bar-chart')).toContainText(
    'Current Year (2023) Target Range: 0.10%–0.50%',
  );
  // Small rates get a smaller scale, so the bars and range stay visible.
  await expect(stage).toContainText('percentage scale from 0% to 1%');
});

test('6C ranges can differ by age', async ({ page }) => {
  await page.goto(
    '/spp-apr-part-b.html?indicator=6&measure=6C&setup=range-by-age&age=3',
  );
  await expect(page.locator('.rate-difference')).toHaveText(
    '0.99 percentage points above the target range.',
  );
  await page.locator('#age-nav [data-age="4"]').click();
  await expect(page.locator('#showing')).toContainText(
    'Age 4 · Target range 1.50%–2.00%',
  );
  await expect(page.locator('.rate-difference')).toHaveText(
    'Within the target range.',
  );
});

test('a missing target or baseline is stated, never shown as zero', async ({
  page,
}) => {
  await page.goto(
    '/spp-apr-part-b.html?indicator=6&measure=6C&setup=no-target',
  );
  await expect(page.locator('.outcomes .outcome').first()).toHaveText(
    'No target set',
  );
  await expect(page.locator('#rate-chart')).toContainText('No target set');
  await expect(page.locator('.quick-summary')).toContainText(
    'has not set a baseline',
  );
  await expect(page.locator('#target')).toHaveCount(0);
  await expect(page.locator('#report')).not.toContainText('0.00% target');
  await page.locator('[data-measure="6A"]').click();
  await expect(page.locator('.outcomes .outcome').first()).toHaveText(
    'Target not met',
  );
});

test('every target setup stays within a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  for (const setup of ['inclusive', 'by-age', 'range', 'range-by-age', 'no-target']) {
    await page.goto(`/spp-apr-part-b.html?indicator=6&measure=6C&setup=${setup}`);
    await expect(page.locator('#trend-chart > *')).toBeVisible();
    await page.locator('.past-results summary').click();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(320);
  }
});

test('Part C share links restore every chart setting', async ({ page }) => {
  await page.goto('/spp-apr-part-c.html?zoom=nonsense');
  await expect(page.locator('#zoom')).toBeChecked();
  await page.locator('.display-settings summary').click();
  await page.locator('#labels').check();
  await page.locator('#target').uncheck();
  // The chart's own button and the settings stay in step.
  await page.getByRole('button', { name: 'Restore full Y-axis' }).click();
  await expect(page.locator('#zoom')).not.toBeChecked();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const link = await page.locator('#share-link').inputValue();
  await page.goto('/spp-apr-part-c.html');
  await page.goto(link);
  for (const [id, checked] of [
    ['zoom', false],
    ['labels', true],
    ['actual', true],
    ['target', false],
  ] as const)
    await expect(page.locator(`#${id}`)).toBeChecked({ checked });
  await page.locator('.display-settings summary').click();
  await page.locator('#actual').uncheck();
  await expect(page.locator('#series-status')).toBeVisible();
});

test('both reports use the same parts, styles and words', async ({ page }) => {
  const describe = async (url: string) => {
    await page.goto(url);
    await expect(page.locator('#rate-chart .a11y-bar-chart__bar')).toHaveCount(3);
    await page.evaluate(() =>
      document.querySelectorAll('details').forEach((d) => (d.open = true)),
    );
    const styles = await page.evaluate(() =>
      [
        '.report-content', '.report-panel', '.report-panel h3', '.report-panel h4',
        '.measurement', '.measurement summary', '.display-settings summary',
        '.quick-summary p:last-child', '.rate-count', '.outcomes dt',
        '.past-results', '.past-results summary', '.past-results thead th',
        '#terms summary', '#terms dt', '#source-notes summary',
        '#rate-chart .a11y-bar-chart__row:nth-child(1) .a11y-bar-chart__bar',
        '#rate-chart .a11y-bar-chart__row:nth-child(2) .a11y-bar-chart__bar',
        '#rate-chart .a11y-bar-chart__row:nth-child(3) .a11y-bar-chart__bar',
      ].map((selector) => {
        const s = getComputedStyle(document.querySelector(selector)!);
        return [selector, s.fontSize, s.fontWeight, s.color, s.background, s.border, s.borderRadius].join(' | ');
      }),
    );
    const words = await page
      .locator('.report-panel h3, .report-panel h4:not([class]), .outcomes dt, summary, .settings-grid label, .past-results thead th, #rate-chart .a11y-bar-chart__row-heading')
      .allInnerTexts();
    const dialogs = [];
    for (const chart of ['a11y-target-line-chart', '#rate-chart']) {
      await page.locator(chart).getByRole('button', { name: 'Data', exact: true }).click();
      const dialog = page.getByRole('dialog');
      // Hidden columns stay in the markup, so check only what readers see.
      expect(await dialog.innerText()).not.toMatch(/unavailable/i);
      dialogs.push(
        await dialog.getByRole('heading').first().innerText(),
        ...(await dialog.getByRole('columnheader').allInnerTexts()),
      );
      await page.keyboard.press('Escape');
    }
    return { styles, words: words.map((w) => w.trim()), dialogs };
  };
  const b = await describe('/spp-apr-part-b.html?indicator=2');
  const c = await describe('/spp-apr-part-c.html');
  expect(c.styles).toEqual(b.styles);
  expect(c.dialogs).toEqual(b.dialogs);
  // Each report names its own category chart, only Part B has a choice of
  // measures (hidden for Indicator 2), and only Part C's result slipped.
  const own = ['Choose a measure', 'Exit reasons', 'Service settings', 'Why did performance slip?'];
  const shared = (words: string[]) => words.filter((w) => !own.includes(w));
  expect(shared(c.words)).toEqual(shared(b.words));
});

for (const [url, tableStatuses] of [
  ['/spp-apr-part-b.html?indicator=6&setup=by-age&measure=6B&age=3', 4],
  ['/spp-apr-part-b.html?indicator=6&setup=no-target&measure=6C', 3],
  ['/spp-apr-part-c.html', 5],
] as const)
  test(`every status uses the same badge: ${url}`, async ({ page }) => {
    await page.goto(url);
    await page.evaluate(() =>
      document.querySelectorAll('details').forEach((d) => (d.open = true)),
    );
    const chart = page.locator('a11y-target-line-chart');
    await chart.locator('canvas').first().hover();
    // The tooltip gives no status when there is no target.
    if (!url.includes('no-target'))
      await expect(chart.locator('.perf-tooltip__status.outcome')).toBeVisible();
    await expect(page.locator('.summary-status .outcome')).toHaveCount(1);
    await expect(page.locator('.past-results td .outcome')).toHaveCount(tableStatuses);
    await chart.getByRole('button', { name: 'Data', exact: true }).click();
    const rows = page.getByRole('dialog').locator('tbody tr');
    await expect(rows.locator('td:nth-child(4) > .outcome')).toHaveCount(await rows.count());
    const styles = await page.locator('.outcome').evaluateAll((badges) =>
      badges.map((badge) => {
        const s = getComputedStyle(badge);
        const text = badge.textContent!;
        return [
          text.startsWith('Target met') ? 'met' : /^(Target not met|Slippage)/.test(text) ? 'unmet' : 'neutral',
          s.color, s.backgroundColor, s.fontSize, s.fontWeight, s.padding, s.borderRadius,
        ].join(' ');
      }),
    );
    // One look for each kind of status.
    expect(new Set(styles).size).toBe(new Set(styles.map((s) => s.split(' ')[0])).size);
  });

for (const name of pages) {
  test(`${name} opens from a file with nothing else to load`, async ({
    page,
  }) => {
    const problems: string[] = [];
    const file = new URL(`../../../dist/mockups/${name}`, import.meta.url).href;
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    page.on('request', (request) => {
      if (!/^(data|blob):/.test(request.url()) && request.url() !== file)
        problems.push(request.url());
    });
    await page.goto(file);
    await expect(page.locator('a11y-target-line-chart canvas').first()).toBeVisible();
    if (name.includes('part-b')) {
      await page.getByRole('link', { name: 'Indicator 6' }).click();
      await page.locator('[data-measure="6B"]').click();
      await expect(page.locator('.quick-summary')).toContainText('18.29%');
    }
    expect(problems).toEqual([]);
  });

  test(`${name} reads as a report, not a component demo`, async ({ page }) => {
    await page.goto(`/${name}`);
    await page.evaluate(() =>
      document.querySelectorAll('details').forEach((d) => (d.open = true)),
    );
    await expect(page.locator('body')).not.toContainText(
      /A11y Charts|chart docs|example(?! State)|prototype|component|npm/i,
    );
    await expect(page.locator('.adapt-footer')).toContainText(
      'Mock-up with illustrative data',
    );
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
    await page.getByRole('button', { name: 'Reports' }).first().click();
    await expect(page.locator('#outside-notice')).toContainText(
      'only the report',
    );
  });

  test(`${name} shares the current view and returns focus`, async ({
    page,
  }) => {
    await page.goto(`/${name}`);
    const share = page.getByRole('button', { name: 'Share', exact: true });
    await share.click();
    await expect(page.locator('#share-link')).toHaveValue(page.url());
    await page.keyboard.press('Escape');
    await expect(share).toBeFocused();
  });

  for (const width of [320, 1440])
    test(`AAA automated sweep: ${name} at ${width}px`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: 900 });
      await page.goto(
        `/${name}${name.includes('part-b') ? '?indicator=6&setup=by-age&measure=6B' : ''}`,
      );
      await expect(page.locator('a11y-target-line-chart canvas').first()).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
      const sweep = () =>
        page.evaluate(async () => {
          const result = await (window as any).axe.run(document, {
            runOnly: {
              type: 'tag',
              values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'wcag2aaa', 'best-practice'],
            },
            rules: { 'color-contrast-enhanced': { enabled: true } },
          });
          return result.violations.map((v: any) => ({
            id: v.id,
            nodes: v.nodes.map((n: any) => `${n.target}: ${n.failureSummary}`),
          }));
        });
      expect(await sweep(), 'Page').toEqual([]);
      await page.evaluate(() =>
        document.querySelectorAll('details').forEach((d) => (d.open = true)),
      );
      expect(await sweep(), 'Sections open').toEqual([]);
      // Includes the line chart's table headers under the ADAPT theme.
      await page
        .locator('a11y-target-line-chart')
        .getByRole('button', { name: 'Data', exact: true })
        .click();
      expect(await sweep(), 'Data dialog').toEqual([]);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Share', exact: true }).click();
      expect(await sweep(), 'Share dialog').toEqual([]);
    });
}
