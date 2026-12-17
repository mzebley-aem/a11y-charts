import '@mzebley-aem/target-line-chart/define';
import '@mzebley-aem/bar-chart/define';
import '@mzebley-aem/target-line-chart/styles.css';
import '@mzebley-aem/bar-chart/styles.css';
import '../../docs/src/examples/adapt-report-theme.css';
import '../shared/frame.css';
import './report.css';
import { openShare } from '../shared/frame.js';
import type { A11yTargetLineChartElement } from '@mzebley-aem/target-line-chart';
import type { A11yBarChartElement } from '@mzebley-aem/bar-chart';
import {
  indicators,
  type Age,
  type Measure,
  type Result,
  type Target,
} from './data.js';
const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const ages: Age[] = ['3', '4', '5'];
const percent = (n: number) => `${n.toFixed(2)}%`;
const count = (n: number) => n.toLocaleString('en-US');
const lowerFirst = (text: string) =>
  text.replace(/^[A-Z]/, (letter) => letter.toLowerCase());
const isRange = (t: Target): t is Exclude<Target, number | null> =>
  t !== null && typeof t !== 'number';
const targetText = (t: Target) =>
  t === null
    ? 'No target set'
    : isRange(t)
      ? `${percent(t.min)}–${percent(t.max)}`
      : percent(t);
/** Whether a rate met a target; null when there was no target to meet. */
const met = (m: Measure, actual: number, target: Target) =>
  target === null
    ? null
    : isRange(target)
      ? actual >= target.min && actual <= target.max
      : m.direction === 'above'
        ? actual >= target
        : actual <= target;
const direction = (m: Measure, r: Result) =>
  isRange(r.target)
    ? 'Within the range is the goal'
    : m.direction === 'above'
      ? 'Higher is better'
      : 'Lower is better';
const outcomeLabel = (m: Measure, actual: number, target: Target) =>
  ({ true: 'Target met', false: 'Target not met', null: 'No target set' })[
    String(met(m, actual, target)) as 'true' | 'false' | 'null'
  ];
const outcomeClass = (m: Measure, r: Result) =>
  ({ true: 'met', false: 'unmet', null: 'neutral' })[
    String(met(m, r.actual, r.target)) as 'true' | 'false' | 'null'
  ];
const points = (n: number) => `${Math.abs(n).toFixed(2)} percentage points`;
function targetDifference({ actual, target }: Result) {
  if (target === null) return 'No target was set for this measure.';
  if (!isRange(target))
    return actual === target
      ? 'Equal to the target.'
      : `${points(actual - target)} ${actual > target ? 'above' : 'below'} the target.`;
  if (actual < target.min)
    return `${points(actual - target.min)} below the target range.`;
  if (actual > target.max)
    return `${points(actual - target.max)} above the target range.`;
  return 'Within the target range.';
}
/** 0–100% for most rates; a smaller round maximum when every value is under 10%. */
function comparisonMaximum({ actual, previous, target }: Result) {
  const highest = Math.max(
    actual,
    previous,
    isRange(target) ? target.max : (target ?? 0),
  );
  return highest >= 10
    ? 100
    : [0.5, 1, 2, 5, 10].find((maximum) => maximum > highest)!;
}
/** The population with its ages narrowed to one, for example "age 3". */
const populationFor = (age?: string) =>
  age
    ? indicator.population.replace(/ages 3–5/, `age ${age}`)
    : indicator.population;

let indicator = indicators[0];
let setup = indicator.setups[0];
let measure = setup.measures[0];
/** A target's age when the state sets one for each; otherwise the category chart's filter. */
let age: Age | 'all' = 'all';
let zoom = true;
let labels = false;
let actual = true;
let target = true;
let renderedSearch = location.search;
const targetsByAge = () => setup.measures[0].results.length > 1;
const currentResult = () =>
  measure.results.find((r) => r.age === age) ?? measure.results[0];
/** Keep the age valid for the current setup: one is required when targets are set by age. */
function normalizeAge() {
  if (!setup.byAge) age = 'all';
  else if (targetsByAge() && age === 'all') age = '3';
}
function readURL() {
  const params = new URLSearchParams(location.search);
  indicator =
    indicators.find((i) => i.id === params.get('indicator')) ?? indicators[0];
  setup =
    indicator.setups.find((s) => s.id === params.get('setup')) ??
    indicator.setups[0];
  measure =
    setup.measures.find((m) => m.id === params.get('measure')) ??
    setup.measures[0];
  age = ages.find((a) => a === params.get('age')) ?? 'all';
  normalizeAge();
  zoom = params.get('zoom') !== 'false';
  labels = params.get('labels') === 'true';
  actual = params.get('actual') !== 'false';
  target = params.get('target') !== 'false';
  renderedSearch = location.search;
}
function updateURL(mode: 'push' | 'replace' = 'replace') {
  const url = new URL(location.href);
  Object.entries({
    indicator: indicator.id,
    measure: measure.id,
    zoom: String(zoom),
    labels: String(labels),
    actual: String(actual),
    target: String(target),
  }).forEach(([key, value]) => url.searchParams.set(key, value));
  if (indicator.setups.length > 1) url.searchParams.set('setup', setup.id);
  else url.searchParams.delete('setup');
  if (setup.byAge) url.searchParams.set('age', age);
  else url.searchParams.delete('age');
  if (url.href !== location.href)
    history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', url);
  renderedSearch = location.search;
  $('#measure-share-status').textContent = '';
}
/** "6A", or "6A, age 4" when the state sets targets by age. */
const code = () => {
  const result = currentResult();
  // An indicator with one measure has no letter to tell it apart.
  const id = setup.measures.length > 1 ? measure.id : `Indicator ${measure.id}`;
  return `${id}${result.age ? `, age ${result.age}` : ''}`;
};
function announceMeasure() {
  const result = currentResult();
  $('#report-status').textContent =
    `Showing ${code()}: ${measure.name}. ${percent(result.actual)} in FFY ${setup.year}. ${outcomeLabel(measure, result.actual, result.target)}.`;
}
function updateSeriesStatus() {
  const notice = document.querySelector<HTMLElement>('#series-status');
  const shown = actual || (target && currentResult().target !== null);
  if (notice) {
    notice.hidden = shown;
    notice.textContent =
      shown
        ? ''
        : 'Nothing is shown on the chart. Use Chart display settings to show a series.';
  }
}
/** Buttons that choose an age; returns focus to the chosen one after a render. */
function renderAgeNav(
  nav: HTMLElement,
  choices: (Age | 'all')[],
  onChoose: () => void,
) {
  nav.replaceChildren(
    ...choices.map((choice) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = choice === 'all' ? 'All ages' : `Age ${choice}`;
      button.dataset.age = choice;
      button.setAttribute('aria-pressed', String(choice === age));
      button.onclick = () => {
        if (age === choice) return;
        age = choice;
        onChoose();
        updateURL('push');
        nav.querySelector<HTMLButtonElement>(`[data-age="${choice}"]`)!.focus();
      };
      return button;
    }),
  );
}
function renderChooser() {
  const result = currentResult();
  // A single-measure indicator has nothing to choose between.
  $('#chooser').hidden = setup.measures.length < 2;
  $('#measure-nav').replaceChildren(
    ...setup.measures.map((m) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = m.name;
      button.dataset.measure = m.id;
      button.setAttribute('aria-pressed', String(m.id === measure.id));
      button.onclick = () => {
        if (measure === m) return;
        measure = m;
        renderMeasure();
        updateURL('push');
        announceMeasure();
        $<HTMLButtonElement>(`[data-measure="${m.id}"]`).focus();
      };
      return button;
    }),
  );
  $('#age-panel').hidden = !targetsByAge();
  if (targetsByAge())
    renderAgeNav($('#age-nav'), ages, () => {
      renderMeasure();
      renderPopulation();
      announceMeasure();
    });
  $('#setup-note').textContent = setup.note ?? '';
  $('#setup-note').hidden = !setup.note;
  $('#showing').textContent = [
    measure.id,
    measure.name,
    result.age ? `Age ${result.age}` : setup.byAge ? 'Ages 3–5' : '',
    isRange(result.target) ? `Target range ${targetText(result.target)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
function renderMeasure() {
  renderChooser();
  const result = currentResult();
  const { year, state } = setup;
  const { baseline, target: goal } = result;
  const hasTarget = goal !== null;
  const rangeTarget = isRange(goal);
  const opened = (selector: string) =>
    document.querySelector<HTMLDetailsElement>(selector)?.open ? 'open' : '';
  const settingsOpen = opened('.display-settings');
  const historyOpen = opened('.past-results');

  const people = lowerFirst(populationFor(result.age));
  const change = result.actual - result.previous;
  const changeText =
    change === 0
      ? `The rate was unchanged from FFY ${year - 1}.`
      : `The rate ${change > 0 ? 'increased' : 'decreased'} by ${points(change)} from ${percent(result.previous)} in FFY ${year - 1}.`;
  const success = met(measure, result.actual, goal);
  const targetPhrase = !hasTarget
    ? '. No target was set'
    : rangeTarget
      ? `, which was ${success ? 'within' : 'outside'} the <strong>${targetText(goal)} target range</strong>`
      : `, which <strong>${success ? 'met' : 'did not meet'} the ${targetText(goal)} target</strong>`;
  const fromBaseline = baseline ? result.actual - baseline.value : 0;
  const baselineText = baseline
    ? `${state} selected FFY ${baseline.year} as the baseline year, when the rate was <strong>${percent(baseline.value)}</strong>. The FFY ${year} rate was <strong>${fromBaseline === 0 ? 'equal to' : `${points(fromBaseline)} ${fromBaseline > 0 ? 'above' : 'below'}`}</strong> the baseline.`
    : `${state} has not set a baseline for this measure.`;
  const goalText = !hasTarget
    ? `${state} has not set targets for this measure.`
    : rangeTarget
      ? `${state}’s yearly goals, each set as a range. A result meets the target when it is between the low and high values, including both.`
      : `${state}’s yearly goals. ${direction(measure, result)}: a result meets the target when it is ${measure.direction === 'above' ? 'equal to or greater than (≥)' : 'equal to or less than (≤)'} the target.`;
  const past = result.history.filter(
    (row) => Number(row.x) < year && row.actual != null,
  );

  $('#measure-content').innerHTML = `
    <section class="report-panel" aria-labelledby="summary-heading">
      <h3 id="summary-heading">Quick Summary</h3>
      <div class="quick-summary">
        <div><h4>Comparison to Target</h4><p>In FFY ${year}, <strong>${percent(result.actual)}</strong> of ${people} ${measure.phrase} (${code()})${targetPhrase}. ${changeText}</p></div>
        <div><h4>Comparison to Baseline</h4><p>${baselineText}</p></div>
      </div>
    </section>
    <section class="report-panel" aria-labelledby="trend-heading">
      <h3 id="trend-heading">Performance over time</h3>
      <p class="view-description">${hasTarget ? `Targets after FFY ${year} are planned; results are not yet reported.` : 'No target set.'}</p>
      <p id="series-status" class="data-note" role="status" hidden></p>
      <div id="trend-chart"></div>
      <details class="display-settings" ${settingsOpen}><summary>Chart display settings</summary><div class="settings-grid">
        <label><input type="checkbox" id="zoom" ${zoom ? 'checked' : ''}> Zoom Y-axis to data</label><label><input type="checkbox" id="labels" ${labels ? 'checked' : ''}> Show values on trend</label><label><input type="checkbox" id="actual" ${actual ? 'checked' : ''}> Show actual series</label>${hasTarget ? `<label><input type="checkbox" id="target" ${target ? 'checked' : ''}> Show target series</label>` : ''}
      </div></details>
      <div class="how-to-read">
        <h4>How to read this chart</h4>
        <p><strong>Actual values:</strong> The percentage of ${people} ${setup.measures.length > 1 ? 'who' : 'and'} ${measure.phrase} (${code()}).</p>
        <p><strong>Target values:</strong> ${goalText}</p>
        <p><strong>Baseline value:</strong> ${baseline ? `The FFY ${baseline.year} starting point of ${percent(baseline.value)}, used to describe longer-term change.` : 'No baseline set.'}</p>
      </div>
    </section>
    <section class="report-panel" aria-labelledby="rate-heading">
      <h3 id="rate-heading">Rate comparison</h3>
      <p class="rate-count"><strong>${count(result.count)} of ${count(result.total)}</strong> ${people} · <span class="direction">${direction(measure, result)}</span></p>
      <div id="rate-chart"></div>
      <p class="rate-difference"><strong>${targetDifference(result)}</strong></p>
      <dl class="outcomes">
        <div><dt>Status</dt><dd><span class="outcome ${outcomeClass(measure, result)}">${outcomeLabel(measure, result.actual, goal)}</span></dd></div>
        <div><dt>Slippage</dt><dd><span class="outcome ${result.slippage ? 'unmet' : 'neutral'}">${result.slippage ? 'Slippage' : 'No slippage'}</span></dd></div>
      </dl>
      ${result.slippageExplanation ? `<details class="slippage"><summary>Why did performance slip?</summary><p>${state}’s explanation:</p><blockquote>${result.slippageExplanation}</blockquote></details>` : ''}
    </section>
    <details class="past-results" ${historyOpen}><summary>Past targets and results</summary>
      <div class="table-scroll" role="region" aria-labelledby="past-caption" tabindex="0"><table>
        <caption id="past-caption">${code()}: results before FFY ${year}</caption>
        <thead><tr><th scope="col">Fiscal year</th><th scope="col">Actual</th><th scope="col">Target</th><th scope="col">Status</th></tr></thead>
        <tbody>${past
          .map(
            (row) =>
              `<tr><th scope="row">${row.x}</th><td>${percent(row.actual!)}</td><td>${targetText(row.target ?? null)}</td><td>${outcomeLabel(measure, row.actual!, row.target ?? null)}</td></tr>`,
          )
          .join('')}</tbody>
      </table></div>
    </details>`;
  renderTrend(result);
  renderRates(result, changeText);
  updateSeriesStatus();
}
function renderTrend(result: Result) {
  const { baseline, target: goal } = result;
  const hasTarget = goal !== null;
  const chart = document.createElement(
    'a11y-target-line-chart',
  ) as A11yTargetLineChartElement;
  const series = () => ({
    initialZoomY: zoom,
    showActualValues: labels,
    showTargetValues: labels && hasTarget,
    showActualLine: actual,
    showTargetLine: target && hasTarget,
  });
  chart.chartTitle = `${code().replace(/^(?!Indicator)/, 'Indicator ')}, ${measure.name}: actual vs. target`;
  chart.config = {
    headingLevel: 4,
    valuePreset: 'percent',
    decimalPlaces: 2,
    // Very small rates need more decimals to keep axis labels distinct.
    axisDecimalPlaces: comparisonMaximum(result) <= 0.5 ? 3 : 1,
    positiveDirection: measure.direction,
    showSummary: false,
    showContext: false,
    showActions: true,
    showControls: false,
    showExplanation: true,
    showGlossary: false,
    dataView: 'dialog',
    fillActual: false,
    // Shade the band between the low and high ends of a range.
    fillTarget: isRange(goal),
    // Without a target, every gap in the data is a target that was not set.
    ...(hasTarget ? {} : { describeMissingAs: 'No target set' }),
    yAxisBaseMin: 0,
    yAxisBaseMax: 100,
    xAxisTitle: 'Federal fiscal year',
    yAxisTitle: 'Percent',
    autoPerPointMinWidth: false,
    dynamicMinWidth: false,
    minWidth: 560,
    ...series(),
  };
  chart.messages = { dataAction: 'Data', closeData: 'Close' };
  chart.data = result.history;
  if (baseline)
    chart.baseline = {
      x: String(baseline.year),
      value: baseline.value,
      explanation: `${setup.state} selected FFY ${baseline.year} as the baseline year.`,
    };
  const boxes = ['zoom', 'labels', 'actual', 'target'] as const;
  const box = (id: (typeof boxes)[number]) =>
    document.querySelector<HTMLInputElement>(`#${id}`);
  chart.addEventListener('a11y-target-line-chart-settings-change', () => {
    zoom = chart.config.initialZoomY ?? zoom;
    actual = chart.config.showActualLine ?? actual;
    if (hasTarget) target = chart.config.showTargetLine ?? target;
    box('zoom')!.checked = zoom;
    box('actual')!.checked = actual;
    if (hasTarget) box('target')!.checked = target;
    updateSeriesStatus();
    updateURL();
  });
  $('#trend-chart').append(chart);
  for (const id of boxes)
    box(id)?.addEventListener('change', () => {
      zoom = box('zoom')!.checked;
      labels = box('labels')!.checked;
      actual = box('actual')!.checked;
      target = box('target')?.checked ?? target;
      chart.config = { ...chart.config, ...series() };
      updateURL();
      updateSeriesStatus();
    });
}
/** The prior year, the target, and the current year on one percentage scale. */
function renderRates(result: Result, changeText: string) {
  const { year } = setup;
  const { target: goal } = result;
  const rangeTarget = isRange(goal);
  const success = met(measure, result.actual, goal);
  const chart = document.createElement('a11y-bar-chart') as A11yBarChartElement;
  chart.chartTitle = `${code()} · ${measure.name}`;
  chart.config = {
    headingLevel: 4,
    scaleMode: 'largest',
    scaleMaximum: comparisonMaximum(result),
    inferTotal: false,
    showTotal: false,
    showPercentages: false,
    showCounts: true,
    countDecimals: 2,
    showSummary: false,
    showActions: true,
    showExplanation: true,
    showGlossary: true,
    showDetails: false,
    showExport: false,
    dataView: 'dialog',
  };
  chart.data = [
    {
      id: 'previous',
      label: `Previous Year Performance (${year - 1})`,
      value: result.previous,
      definition: 'The rate the state reported for the year before.',
    },
    // A single target is its own bar; a range is marked on the result's bar.
    ...(rangeTarget
      ? []
      : [
          {
            id: 'target',
            label: `Current Year (${year}) Target`,
            value: goal as number | null,
            definition: 'The rate the state aimed to reach this year.',
          },
        ]),
    {
      id: 'actual',
      label: `Current Year Performance (${year})`,
      value: result.actual,
      definition: `${count(result.count)} divided by ${count(result.total)} ${lowerFirst(populationFor(result.age))}.${rangeTarget ? ' The marked band is the target range.' : ''}`,
      ...(rangeTarget ? { target: goal } : {}),
    },
  ];
  chart.messages = {
    showData: 'Data',
    countHeader: 'Rate',
    categoryHeader: 'Reporting period',
    missingValue: 'No target set',
    targetRange: '{min}–{max}',
    // The range has no bar of its own, so its label sits under the marked band.
    targetBelow: `Current Year (${year}) Target Range: {target}`,
    targetWithin: `Current Year (${year}) Target Range: {target}`,
    targetAbove: `Current Year (${year}) Target Range: {target}`,
    targetUnavailable: 'Not shown',
    scaleShared: 'Bars use a percentage scale from 0% to {maximum}%',
  };
  chart.explanation = `<p>The rate was ${percent(result.actual)} in FFY ${year}. ${goal === null ? 'No target was set.' : `The target${rangeTarget ? ' range' : ''} was ${targetText(goal)}. ${direction(measure, result)}. The target was ${success ? 'met' : 'not met'}.`} ${changeText}</p>`;
  chart.formatValue = ({ value }) => percent(value);
  $('#rate-chart').classList.toggle('has-target-bar', typeof goal === 'number');
  $('#rate-chart').append(chart);
}
function render() {
  document.title = `Indicator ${indicator.id}: ${indicator.title} · IDEA Part B SPP/APR · ADAPT`;
  $('#report-context').textContent =
    `${setup.state} · IDEA Part B · FFY ${setup.year}`;
  $('#indicator-nav').replaceChildren();
  indicators.forEach((i) => {
    const link = document.createElement('a');
    link.href = `?indicator=${i.id}`;
    link.innerHTML = `<span>Indicator ${i.id}</span> ${i.title}`;
    if (i.id === indicator.id) link.setAttribute('aria-current', 'page');
    link.onclick = (event) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      )
        return;
      event.preventDefault();
      if (indicator.id === i.id) return;
      indicator = i;
      setup = i.setups[0];
      measure = setup.measures[0];
      age = 'all';
      normalizeAge();
      render();
      updateURL('push');
      $('#indicator-title').focus();
    };
    const item = document.createElement('li');
    item.append(link);
    $('#indicator-nav').append(item);
  });
  $('#indicator-title').textContent = `Indicator ${indicator.id}: ${indicator.title}`;
  $('#indicator-description').textContent = indicator.description;
  $('#measurement-text').textContent = indicator.measurement;
  $('#measure-definitions').replaceChildren(
    ...setup.measures
      .filter((m) => m.definition)
      .flatMap((m) => {
        const term = document.createElement('dt');
        term.textContent = `${m.id}: ${m.name}`;
        const definition = document.createElement('dd');
        definition.textContent = m.definition;
        return [term, definition];
      }),
  );
  $('#measure-definitions').hidden = setup.measures.length < 2;
  renderMeasure();
  renderPopulation();
  $('#source-list').replaceChildren(
    ...setup.notes.map((note) => {
      const li = document.createElement('li');
      li.textContent = note;
      return li;
    }),
  );
}
function renderPopulation() {
  const selected = age === 'all' ? undefined : age;
  const group = selected && setup.byAge?.[selected];
  const total = group ? group.total : setup.total;
  const categories = setup.categories.map(([label, value], i) => ({
    id: `category-${i}`,
    label,
    value: group ? group.counts[i] : value,
  }));
  // When targets are set by age, the choice above already covers this chart.
  const filter = Boolean(setup.byAge) && !targetsByAge();
  $('#population-age').hidden = !filter;
  if (filter)
    renderAgeNav($('#population-age-nav'), ['all', ...ages], () => {
      renderPopulation();
      $('#report-status').textContent =
        `Category chart shows ${age === 'all' ? 'all ages' : `age ${age}`}.`;
    });
  $('#population-heading').textContent =
    indicator.id === '2' ? 'Exit reasons' : indicator.title;
  $('#population-description').textContent =
    `${count(total)} ${lowerFirst(populationFor(selected))} were reported in FFY ${setup.year}.`;
  const population = $<A11yBarChartElement>('#population-chart');
  population.chartTitle = 'Reported population by category';
  population.total = total;
  population.config = {
    headingLevel: 3,
    scaleMode: 'population-share',
    inferTotal: false,
    showTotal: true,
    showCounts: true,
    showPercentages: true,
    percentageDecimals: 2,
    showSummary: false,
    showActions: true,
    showExplanation: true,
    showGlossary: false,
    showDetails: false,
    dataView: 'dialog',
  };
  population.messages = { showData: 'Data' };
  population.data = categories;
  const listed = categories.reduce((sum, { value }) => sum + value, 0);
  $('#population-note').textContent =
    listed < total
      ? `These categories cover ${count(listed)} of ${count(total)} children; the other ${count(total - listed)} are in environments not listed here. Percentages use the full reported population, so they do not sum to 100%.`
      : 'Percentages use the full reported population. Values may differ slightly due to rounding.';
}
async function copyViewLink(status: HTMLElement) {
  updateURL();
  try {
    await navigator.clipboard.writeText(location.href);
    status.textContent =
      'Link copied. It includes your selections and display settings.';
  } catch {
    openShare();
  }
}
$('#measure-share').onclick = () => copyViewLink($('#measure-share-status'));
window.addEventListener('popstate', () => {
  // Fragment links are native navigation: do not reload or steal their focus.
  if (location.search === renderedSearch) return;
  readURL();
  render();
  $('#indicator-title').focus();
});
readURL();
render();
