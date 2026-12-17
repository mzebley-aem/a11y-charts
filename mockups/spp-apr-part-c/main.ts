import '@mzebley-aem/target-line-chart/define';
import '@mzebley-aem/target-line-chart/styles.css';
import '@mzebley-aem/bar-chart/define';
import '@mzebley-aem/bar-chart/styles.css';
import type {
  A11yTargetLineChartConfig,
  A11yTargetLineChartElement,
  A11yTargetLineChartSettingsChangeDetail,
} from '@mzebley-aem/target-line-chart';
import type { A11yBarChartElement } from '@mzebley-aem/bar-chart';
import '../../docs/src/examples/adapt-report-theme.css';
import '../shared/frame.css';
import '../shared/frame.js';
import './report.css';

const chart = document.querySelector<A11yTargetLineChartElement>('a11y-target-line-chart');

// The display settings a reader can change, kept in the URL so that a shared
// link opens the same view.
const toggles = [
  'initialZoomY',
  'showActualLine',
  'showTargetLine',
  'showActualValues',
  'showTargetValues',
  'fillActual',
  'fillTarget',
];
const patterns = ['actualPattern', 'targetPattern'];

function settingsFromURL(): Partial<A11yTargetLineChartConfig> {
  const params = new URLSearchParams(location.search);
  const settings: Record<string, boolean | string> = {};
  for (const key of toggles) {
    const value = params.get(key);
    if (value === 'true' || value === 'false') settings[key] = value === 'true';
  }
  for (const key of patterns) {
    const value = params.get(key);
    if (value && ['none', 'diagonal', 'dots', 'horizontal'].includes(value)) settings[key] = value;
  }
  return settings;
}

function saveSettingToURL(setting: string, value: unknown): void {
  if (!toggles.includes(setting) && !patterns.includes(setting)) return;
  const url = new URL(location.href);
  url.searchParams.set(setting, String(value));
  history.replaceState(null, '', url);
}

function labelForControl(root: Element, control: string): HTMLLabelElement | undefined {
  return root.querySelector<HTMLInputElement>(`input[data-control="${control}"]`)?.closest('label') ?? undefined;
}

function selectLabelForControl(root: Element, control: string): HTMLLabelElement | undefined {
  return root.querySelector<HTMLSelectElement>(`select[data-control="${control}"]`)?.closest('label') ?? undefined;
}

function relabelControl(label: HTMLLabelElement, text: string): void {
  for (const node of [...label.childNodes]) {
    if (node.nodeType === Node.TEXT_NODE) node.remove();
  }
  label.append(document.createTextNode(text));
}

function createControlGroup(
  heading: string,
  controls: Array<{ label: HTMLLabelElement; text: string }>,
  modifier = ''
): HTMLDivElement {
  const group = document.createElement('div');
  group.className = `report-chart-control-group${modifier ? ` ${modifier}` : ''}`;

  const title = document.createElement('span');
  title.className = 'report-chart-control-group__title';
  title.textContent = heading;

  const choices = document.createElement('div');
  choices.className = 'report-chart-control-group__choices';
  for (const control of controls) {
    relabelControl(control.label, control.text);
    choices.append(control.label);
  }

  group.append(title, choices);
  return group;
}

function createPatternGroup(
  actualPattern: HTMLLabelElement,
  targetPattern: HTMLLabelElement
): HTMLDivElement {
  const group = document.createElement('div');
  group.className = 'report-chart-control-group report-chart-control-group--patterns';

  const title = document.createElement('span');
  title.className = 'report-chart-control-group__title';
  title.textContent = 'Fill Patterns';

  const choices = document.createElement('div');
  choices.className = 'report-chart-control-group__choices report-chart-pattern-choices';
  for (const [label, text] of [[actualPattern, 'Actual pattern'], [targetPattern, 'Target pattern']] as const) {
    const select = label.querySelector('select');
    if (!select) continue;
    const solid = select.querySelector<HTMLOptionElement>('option[value="none"]');
    if (solid) solid.textContent = 'Solid';
    const labelText = document.createElement('span');
    labelText.textContent = text;
    label.className = 'report-chart-pattern-control';
    label.replaceChildren(labelText, select);
    choices.append(label);
  }

  group.append(title, choices);
  return group;
}

function syncReportChartControls(fieldset: HTMLFieldSetElement): void {
  for (const [fillControl, patternControl] of [['fillActual', 'actualPattern'], ['fillTarget', 'targetPattern']] as const) {
    const fill = fieldset.querySelector<HTMLInputElement>(`input[data-control="${fillControl}"]`);
    const pattern = fieldset.querySelector<HTMLSelectElement>(`select[data-control="${patternControl}"]`);
    if (!fill || !pattern) continue;
    pattern.disabled = !fill.checked;
    pattern.closest('label')?.classList.toggle('is-disabled', pattern.disabled);
  }
}

function applyReportChartControls(): void {
  if (!chart) return;
  const fieldset = chart.querySelector<HTMLFieldSetElement>('.a11y-target-line-chart__controls fieldset');
  if (!fieldset) return;
  if (fieldset.querySelector('.report-chart-control-group')) {
    syncReportChartControls(fieldset);
    return;
  }

  const zoomYAxis = labelForControl(fieldset, 'initialZoomY');
  const showActualLine = labelForControl(fieldset, 'showActualLine');
  const showTargetLine = labelForControl(fieldset, 'showTargetLine');
  const showActualValues = labelForControl(fieldset, 'showActualValues');
  const showTargetValues = labelForControl(fieldset, 'showTargetValues');
  const fillActual = labelForControl(fieldset, 'fillActual');
  const fillTarget = labelForControl(fieldset, 'fillTarget');
  const actualPattern = selectLabelForControl(fieldset, 'actualPattern');
  const targetPattern = selectLabelForControl(fieldset, 'targetPattern');
  if (!zoomYAxis || !showActualLine || !showTargetLine || !showActualValues || !showTargetValues || !fillActual || !fillTarget || !actualPattern || !targetPattern) return;

  const legend = fieldset.querySelector('legend') ?? document.createElement('legend');
  legend.textContent = 'Chart display settings';
  legend.className = 'visually-hidden';

  const scale = createControlGroup('Scale', [
    { label: zoomYAxis, text: 'Zoom Y-axis to data' }
  ], 'report-chart-control-group--scale');
  zoomYAxis.classList.add('report-chart-switch');
  zoomYAxis.querySelector('input')?.classList.add('report-chart-switch__input');

  const series = createControlGroup('Series', [
    { label: showActualLine, text: 'Show actual series' },
    { label: showTargetLine, text: 'Show target series' }
  ]);
  const values = createControlGroup('Values', [
    { label: showActualValues, text: 'Display actual values' },
    { label: showTargetValues, text: 'Display target values' }
  ]);
  const fills = createControlGroup('Fill Area', [
    { label: fillActual, text: 'Display actual fill' },
    { label: fillTarget, text: 'Display target fill' }
  ]);
  const patterns = createPatternGroup(actualPattern, targetPattern);

  fieldset.replaceChildren(legend, scale, series, values, fills, patterns);
  syncReportChartControls(fieldset);
}

if (chart) {
  chart.addEventListener('a11y-target-line-chart-settings-change', (event) => {
    const { setting, value } = (event as CustomEvent<A11yTargetLineChartSettingsChangeDetail>).detail;
    saveSettingToURL(setting, value);
    queueMicrotask(applyReportChartControls);
  });

  chart.config = {
    announceChanges: true,
    autoDetectGaps: true,
    axisDecimalPlaces: 2,
    contextNote: 'Targets for FFY 2024 and FFY 2025 are planned values; actual results have not yet been reported.',
    decimalPlaces: 2,
    describeMissingAs: '-',
    headingLevel: 3,
    initialZoomY: true,
    stepperVisibility: 'auto',
    wrapAround: true,
    ...settingsFromURL()
  };

  chart.messages = { dataAction: 'Data', closeData: 'Close' };
  chart.baseline = {
    x: 2018,
    value: 0.85,
    explanation: 'Example State selected FFY 2018 as the baseline year for Indicator 5.'
  };

  chart.data = [
    { x: 2018, actual: 0.85, target: 1.03 },
    { x: 2019, actual: 1.00, target: 0.97 },
    { x: 2020, actual: 0.03, target: 0.97 },
    { x: 2021, actual: 0.93, target: 0.97 },
    { x: 2022, actual: 1.03, target: 0.98 },
    { x: 2023, actual: 0.83, target: 0.99 },
    { x: 2024, target: 1.00 },
    { x: 2025, target: 1.10 }
  ];

  queueMicrotask(applyReportChartControls);
}

// FFY 2023 result: the prior year, the target, and the actual rate on one
// percentage scale. These are independent rates, not shares of a total.
const rateComparison = document.querySelector<A11yBarChartElement>('#rate-comparison');
if (rateComparison) {
  rateComparison.chartTitle = 'Rate comparison';
  rateComparison.config = {
    headingLevel: 4,
    scaleMode: 'largest',
    inferTotal: false,
    showTotal: false,
    showPercentages: false,
    showCounts: true,
    countDecimals: 2,
    showSummary: false,
    showActions: true,
    showExplanation: true,
    showGlossary: false,
    showDetails: false,
    showExport: false,
    dataView: 'dialog'
  };
  rateComparison.messages = { showData: 'Data', countHeader: 'Rate', categoryHeader: 'Value' };
  rateComparison.explanation =
    '<p>The FFY 2023 rate was 0.83%, 0.16 percentage points below the 0.99% target and 0.20 percentage points below the FFY 2022 rate of 1.03%. Higher is better.</p>';
  rateComparison.formatValue = ({ value }) => `${value.toFixed(2)}%`;
  rateComparison.data = [
    { id: 'previous', label: 'FFY 2022 actual', value: 1.03 },
    { id: 'target', label: 'FFY 2023 target', value: 0.99 },
    { id: 'actual', label: 'FFY 2023 actual', value: 0.83 }
  ];
}

// Where the 125 infants with IFSPs primarily received services.
const settings = document.querySelector<A11yBarChartElement>('#settings-chart');
if (settings) {
  settings.chartTitle = 'Infants by primary service setting, FFY 2023';
  settings.total = 125;
  settings.config = {
    headingLevel: 4,
    scaleMode: 'population-share',
    inferTotal: false,
    showTotal: true,
    showCounts: true,
    showPercentages: true,
    percentageDecimals: 1,
    showSummary: true,
    showActions: true,
    showExplanation: false,
    showGlossary: true,
    showDetails: false,
    dataView: 'dialog'
  };
  settings.messages = { showData: 'Data', total: 'Infants with IFSPs' };
  settings.data = [
    { id: 'home', label: 'Home', value: 89, definition: 'Services provided in the child’s home.' },
    { id: 'community', label: 'Community-based setting', value: 25, definition: 'Services in a community setting, such as a child care program.' },
    { id: 'other', label: 'Other setting', value: 11, definition: 'Services provided in any other setting.' }
  ];
}
