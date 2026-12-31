import '@mzebley-aem/target-line-chart/define';
import '@mzebley-aem/target-line-chart/styles.css';
import '@mzebley-aem/bar-chart/define';
import '@mzebley-aem/bar-chart/styles.css';
import type { A11yTargetLineChartElement } from '@mzebley-aem/target-line-chart';
import type { A11yBarChartElement } from '@mzebley-aem/bar-chart';
import '../../docs/src/examples/adapt-report-theme.css';
import '../shared/frame.css';
import '../shared/frame.js';
import '../shared/report.css';
import './report.css';
import { badgeChart } from '../shared/badges.js';
import {
  categoryConfig,
  categoryMessages,
  percent,
  showRateComparison,
  trendConfig,
  trendMessages,
} from '../shared/charts.js';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;

/** Year, actual, target. */
const results: [number, number | null, number][] = [
  [2018, 0.85, 1.03],
  [2019, 1.0, 0.97],
  [2020, 0.03, 0.97],
  [2021, 0.93, 0.97],
  [2022, 1.03, 0.98],
  [2023, 0.83, 0.99],
  [2024, null, 1.0],
  [2025, null, 1.1],
];

// Display settings live in the URL, so a shared link opens the same view.
const settings = { zoom: true, labels: false, actual: true, target: true };
type Setting = keyof typeof settings;
const names = Object.keys(settings) as Setting[];
const params = new URLSearchParams(location.search);
for (const name of names) {
  const value = params.get(name);
  if (value === 'true' || value === 'false') settings[name] = value === 'true';
}

const trend = $<A11yTargetLineChartElement>('#trend-chart');
const series = () => ({
  initialZoomY: settings.zoom,
  showActualValues: settings.labels,
  showTargetValues: settings.labels,
  showActualLine: settings.actual,
  showTargetLine: settings.target,
});
function showSettings() {
  for (const name of names)
    $<HTMLInputElement>(`#${name}`).checked = settings[name];
  const notice = $('#series-status');
  notice.hidden = settings.actual || settings.target;
  notice.textContent = notice.hidden
    ? ''
    : 'Nothing is shown on the chart. Use Chart display settings to show a series.';
}
function saveSettings() {
  const url = new URL(location.href);
  for (const name of names) url.searchParams.set(name, String(settings[name]));
  history.replaceState(null, '', url);
  showSettings();
}
trend.chartTitle = 'Indicator 5, Child Find rate: actual vs. target';
trend.config = { ...trendConfig, positiveDirection: 'above', ...series() };
trend.messages = trendMessages(true);
trend.baseline = {
  x: 2018,
  value: 0.85,
  explanation: 'Example State selected FFY 2018 as the baseline year.',
};
trend.data = results.map(([x, actual, target]) => ({ x, actual, target }));
badgeChart(trend);
showSettings();
for (const name of names)
  $<HTMLInputElement>(`#${name}`).addEventListener('change', (event) => {
    settings[name] = (event.target as HTMLInputElement).checked;
    trend.config = { ...trend.config, ...series() };
    saveSettings();
  });
// The chart's own zoom button and legend change these settings too.
trend.addEventListener('a11y-target-line-chart-settings-change', () => {
  settings.zoom = trend.config.initialZoomY ?? settings.zoom;
  settings.actual = trend.config.showActualLine ?? settings.actual;
  settings.target = trend.config.showTargetLine ?? settings.target;
  saveSettings();
});

showRateComparison($('#rate-chart'), {
  title: 'Indicator 5 · Child Find rate',
  year: 2023,
  previous: 1.03,
  actual: 0.83,
  target: 0.99,
  actualDefinition: '125 divided by 15,147 infants from birth to age one.',
  explanation:
    'The rate was 0.83% in FFY 2023. The target was 0.99%. Higher is better. The target was not met. The rate decreased by 0.20 percentage points from 1.03% in FFY 2022.',
});

$('#past-rows').innerHTML = results
  .filter(([year]) => year < 2023)
  .map(([year, actual, target]) => {
    const met = actual! >= target;
    return `<tr><th scope="row">${year}</th><td>${percent(actual!)}</td><td>${percent(target)}</td><td><span class="outcome ${met ? 'met' : 'unmet'}">${met ? 'Target met' : 'Target not met'}</span></td></tr>`;
  })
  .join('');

// Where the 125 infants with IFSPs primarily received services.
const services = $<A11yBarChartElement>('#settings-chart');
services.chartTitle = 'Infants by primary service setting';
services.total = 125;
services.config = { ...categoryConfig, showGlossary: true };
services.messages = categoryMessages;
services.data = [
  { id: 'home', label: 'Home', value: 89, definition: 'Services provided in the child’s home.' },
  { id: 'community', label: 'Community-based setting', value: 25, definition: 'Services in a community setting, such as a child care program.' },
  { id: 'other', label: 'Other setting', value: 11, definition: 'Services provided in any other setting.' },
];
