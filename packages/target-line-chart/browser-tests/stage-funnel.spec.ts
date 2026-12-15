import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { catalogs, ENGLISH_MESSAGES } from '../../../docs/src/examples/stage-funnel/locales.js';
const require = createRequire(import.meta.url);
const ROUTE = '/examples/stage-funnels/';

test('keyboard: one tab stop for the stage radios, arrow keys choose, and the page hears it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(ROUTE);
  const chart = page.locator('#funnel-single a11y-stage-funnel');
  const none = chart.getByRole('radio', { name: 'No stage selected' });
  await expect(chart.getByRole('group', { name: 'Choose a stage' })).toBeVisible();
  await none.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const referred = chart.getByRole('radio', { name: 'Referred to Part B' });
  await expect(referred).toBeChecked();
  await expect(referred).toBeFocused();
  await expect(chart.locator('.a11y-stage-funnel__selected-summary')).toHaveText('Selected stage. Referred to Part B: 261 children, 88% of the 298 at the start.');
  await expect(chart.getByRole('status')).toHaveText('Selected stage. Referred to Part B: 261 children, 88% of the 298 at the start.');
  await expect(page.locator('#funnel-selection')).toHaveText('The page heard: Referred to Part B.');
  // The loss into a stage closes the stage before it, so Tab from the first
  // stage reaches that loss's reasons before leaving the radio group's area.
  await page.keyboard.press('ArrowUp');
  await expect(chart.getByRole('radio', { name: 'Exiting Part C' })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(chart.getByRole('button', { name: 'Reasons: Not referred' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(chart.getByRole('button', { name: 'Reasons: Not referred' })).toHaveAttribute('aria-expanded', 'true');
  await expect(chart).toContainText('Moved out of state: 12 children, 32% of these 37.');
  expect(errors).toEqual([]);
});

test('touch: tapping a stage label selects it and the data dialog and CSV agree', async ({ page }) => {
  await page.goto(ROUTE);
  const chart = page.locator('#funnel-single a11y-stage-funnel');
  await chart.locator('label.a11y-stage-funnel__choice', { hasText: 'Found eligible' }).click();
  await expect(chart.getByRole('radio', { name: 'Found eligible' })).toBeChecked();
  const choice = await chart.locator('label.a11y-stage-funnel__choice').first().boundingBox();
  expect(choice!.height).toBeGreaterThanOrEqual(44);
  const data = chart.getByRole('button', { name: 'View complete data', exact: true });
  await data.click();
  const dialog = chart.getByRole('dialog');
  await expect(dialog.getByRole('row', { name: /Found eligible/ })).toContainText('259');
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download CSV', exact: true }).click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(csv).toContain('Reason for Not referred: Moved out of state');
  await page.keyboard.press('Escape');
  await expect(data).toBeFocused();
});

test('suppressed stages never leak through text, the table or the CSV', async ({ page }) => {
  await page.goto(ROUTE);
  const chart = page.locator('#funnel-dispute a11y-stage-funnel');
  await expect(chart.locator('.a11y-stage-funnel__summary')).toContainText('left out');
  await chart.getByRole('button', { name: 'View complete data', exact: true }).click();
  const dialog = chart.getByRole('dialog');
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download CSV', exact: true }).click();
  const csv = await readFile(await (await download).path(), 'utf8');
  // Report issued sits between 171 and 152, so neither loss next to it may be shown,
  // and the dismissed reason is suppressed, so the recorded total is hidden.
  for (const text of [await chart.innerText(), csv]) {
    expect(text).not.toMatch(/\b19\b|\b14\b|recorded for/);
  }
});

test('comparison shows one layout at a time and narrows into group blocks', async ({ page }) => {
  await page.goto(ROUTE);
  const chart = page.locator('#funnel-compare a11y-stage-funnel');
  const wide = chart.locator('.a11y-stage-funnel__compare-table');
  await expect(wide).toBeVisible();
  await expect(wide.getByRole('rowheader', { name: 'All children' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(wide).toBeHidden();
  await expect(chart.locator('.a11y-stage-funnel__compare-narrow > li')).toHaveCount(4);
  await expect(chart).toContainText('Diagnosed condition: 30 of 87 children reached Part B participants (34%).');
});

test('the language setting localizes both examples', async ({ page }) => {
  await page.goto(ROUTE);
  await page.locator('#funnel-locale').selectOption('fr-FR');
  const single = page.locator('#funnel-single a11y-stage-funnel');
  await expect(single.getByRole('heading', { name: 'De la partie C à la partie B' })).toBeVisible();
  await expect(single.locator('.a11y-stage-funnel__summary')).toContainText('298 enfants');
  await expect(single).toHaveAttribute('lang', 'fr');
  await page.locator('#funnel-locale').selectOption('es-MX');
  await expect(page.locator('#funnel-compare a11y-stage-funnel')).toContainText('Todos los niños');
});

test('localized catalogs cover all component messages and preserve placeholders', () => {
  const placeholders = (value: string) => [...value.matchAll(/\{([^}]+)\}/g)].map(match => match[1]).sort().join(',');
  const failures: string[] = [];
  for (const locale of ['fr-FR', 'es-MX'] as const) for (const [key, english] of Object.entries(ENGLISH_MESSAGES)) {
    const translated = (catalogs[locale] as Record<string, unknown>)[key];
    if (typeof translated !== 'string' || placeholders(translated) !== placeholders(english as string)) failures.push(`${locale}: ${key}`);
  }
  expect(failures).toEqual([]);
});

/** The rightmost visible edge of the funnel demo's content. */
const demoRightEdge = (page: Page) => page.evaluate(() =>
  Math.max(0, ...[...document.querySelectorAll<HTMLElement>('.funnel-demo *')]
    .filter(element => !element.closest('[class*="visually-hidden"]') && element.getBoundingClientRect().width > 0)
    .map(element => element.getBoundingClientRect().right)));

test('WCAG 2.2 AA automated checks, reflow and forced colors', async ({ page }) => {
  await page.goto(ROUTE);
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const scan = () => page.evaluate(async () => (await (window as any).axe.run({ include: [['main']] }, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  })).violations.map((v: any) => ({ id: v.id, nodes: v.nodes.map((n: any) => ({ target: n.target, failure: n.failureSummary })) })));
  expect(await scan()).toEqual([]);
  const chart = page.locator('#funnel-single a11y-stage-funnel');
  await chart.getByRole('button', { name: 'Explain', exact: true }).click();
  await chart.getByRole('button', { name: 'Glossary', exact: true }).click();
  await chart.getByRole('button', { name: 'Reasons: Not referred' }).click();
  await chart.getByRole('radio', { name: 'Found eligible' }).check();
  expect(await scan()).toEqual([]);
  await chart.getByRole('button', { name: 'View complete data' }).click();
  expect(await scan()).toEqual([]);
  await page.keyboard.press('Escape');
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  const fill = await chart.locator('.a11y-stage-funnel__fill').first().evaluate(element => getComputedStyle(element).backgroundColor);
  const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(fill).not.toBe(canvas);
  await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; }' });
  await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(chart.getByRole('radio', { name: 'Found eligible' })).toBeVisible();
  await expect.poll(() => demoRightEdge(page)).toBeLessThanOrEqual(320);
});
