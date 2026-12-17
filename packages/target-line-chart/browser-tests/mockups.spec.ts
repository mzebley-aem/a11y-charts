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
  await expect(page.locator('.result-summary')).toContainText('7.72%');
  // One measure: nothing to choose between, so no measure buttons.
  await expect(page.locator('#measure-nav')).toBeHidden();
  await page.getByRole('link', { name: 'Indicator 6 Preschool Environments' }).click();
  await expect(page.locator('#measure-nav')).toBeVisible();
  await page.locator('[data-measure="6B"]').click();
  await expect(page.locator('[data-measure="6B"]')).toHaveText(
    '6B · Separate class, school, or facility',
  );
  await expect(page.locator('.result-summary')).toContainText('18.29%');
  await expect(page.locator('.badges .outcome')).toHaveText([
    'Target not met',
    'No slippage',
  ]);
  await expect(page.locator('.result-summary')).toContainText(
    '7.91 percentage points above the 2019 baseline of 20.21%',
  );
  await expect(page.locator('.view-description')).toContainText(
    'Targets after FFY 2023 are planned',
  );
  await expect(page.locator('#chart-stage a11y-target-line-chart')).toHaveJSProperty(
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
  await page
    .getByRole('button', { name: '2023 comparison', exact: true })
    .click();
  await expect(page.locator('#chart-stage a11y-bar-chart')).toBeVisible();
  await expect(page.locator('#chart-stage')).toContainText('28.12%');
  await page.locator('.display-settings summary').click();
  await page.locator('#pattern').selectOption('diagonal');
  const sharedURL = page.url();
  await page.goto(sharedURL);
  await expect(page.locator('[data-measure="6B"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page.getByRole('button', { name: '2023 comparison', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#pattern')).toHaveValue('diagonal');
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
    .locator('#chart-stage')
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
  await expect(page.locator('#report-status')).toContainText('Measure 6B');
  await page
    .getByRole('button', { name: '2023 comparison', exact: true })
    .click();
  await page.goBack();
  await expect(page.locator('[data-view="trend"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('[data-measure="6B"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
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
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6B&view=comparison');
  const stage = page.locator('#chart-stage');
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
    .locator('#chart-stage')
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
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6B&view=comparison');
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole('button', { name: 'Copy link to this measure', exact: true })
    .click();
  await expect(page.locator('#measure-share-status')).toContainText(
    'Link copied',
  );
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('measure=6B');
  expect(copied).toContain('view=comparison');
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
  await expect(page.locator('.age-results li')).toHaveCount(9);
  // An age is always chosen.
  await expect(page.locator('#measure-content h3')).toContainText('age 3');
  await expect(page.locator('.result-summary')).toContainText('31.95%');
  await expect(page.locator('.result-summary')).toContainText('28.80%');
  await expect(page.locator('.badges')).toContainText('Slippage');
  await page.locator('.slippage summary').click();
  await expect(page.locator('.slippage blockquote')).toContainText(
    'increased by 103 students',
  );
  await page.locator('#age-nav [data-age="5"]').click();
  await expect(page.locator('#age-nav [data-age="5"]')).toBeFocused();
  await expect(page.locator('#report-status')).toContainText(
    'Measure 6B, age 5',
  );
  await expect(page.locator('.result-summary')).toContainText('12.16%');
  await expect(page.locator('.badges')).toContainText('No slippage');
  await expect(page.locator('.slippage')).toHaveCount(0);
  await expect(page.locator('#population-description')).toContainText(
    '3,018 preschool children with IEPs age 5',
  );
  await page.reload();
  await expect(page.locator('.result-summary')).toContainText('12.16%');
  await page.goBack();
  await expect(page.locator('.result-summary')).toContainText('31.95%');
  await page.goBack();
  await expect(page.locator('#report-context')).toContainText('Hawaii');
});

test('an inclusive target filters only the category chart by age', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6A');
  const summary = await page.locator('.result-summary').innerText();
  await page.locator('#population-age-nav [data-age="3"]').click();
  await expect(page.locator('#population-age-nav [data-age="3"]')).toBeFocused();
  await expect(page.locator('#population-description')).toContainText('2,814');
  await expect(page.locator('#population-chart')).toHaveJSProperty('total', 2814);
  expect(await page.locator('.result-summary').innerText()).toBe(summary);
  await page.getByRole('link', { name: 'Indicator 5 Education Environments' }).click();
  await expect(page.locator('#population-age')).toBeHidden();
  await expect(page).not.toHaveURL(/setup=|age=/);
});

test('a target range is judged and described as a range in both views', async ({
  page,
}) => {
  await page.goto('/spp-apr-part-b.html?indicator=6&measure=6C&setup=range');
  await expect(page.locator('[data-measure="6C"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.result-summary')).toContainText(
    '0.10% to 0.50% target range',
  );
  await expect(page.locator('.result-summary')).toContainText(
    'Within the target range.',
  );
  await expect(page.locator('.direction')).toHaveText(
    'Within the range is the goal',
  );
  const stage = page.locator('#chart-stage');
  await stage.getByRole('button', { name: 'Data', exact: true }).click();
  // 2021 was below the low end, so it missed the range.
  await expect(
    page.getByRole('dialog').getByRole('row', { name: /^2021/ }),
  ).toContainText('Target not met');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '2023 comparison' }).click();
  await expect(stage.locator('a11y-bar-chart')).toContainText(
    '0.10% to 0.50%',
  );
  // Small rates get a smaller scale, so the bars and range stay visible.
  await expect(stage).toContainText('percentage scale from 0% to 1%');
  await expect(stage).not.toContainText('FFY 2023 target');
});

test('every target setup stays within a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  for (const setup of ['inclusive', 'by-age', 'range'])
    for (const view of ['trend', 'comparison']) {
      await page.goto(
        `/spp-apr-part-b.html?indicator=6&measure=6C&setup=${setup}&view=${view}`,
      );
      await expect(page.locator('#chart-stage > *')).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(320);
    }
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
      await expect(page.locator('.result-summary')).toContainText('18.29%');
    }
    expect(problems).toEqual([]);
  });

  test(`${name} reads as a report, not a component demo`, async ({ page }) => {
    await page.goto(`/${name}`);
    await page.evaluate(() =>
      document.querySelectorAll('details').forEach((d) => (d.open = true)),
    );
    await expect(page.locator('body')).not.toContainText(
      /A11y Charts|chart docs|example|prototype|component|npm/i,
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
      await page.goto(`/${name}`);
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
