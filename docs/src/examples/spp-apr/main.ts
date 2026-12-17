import '@mzebley-aem/target-line-chart/define';
import '@mzebley-aem/bar-chart/define';
import '@mzebley-aem/target-line-chart/styles.css';
import '@mzebley-aem/bar-chart/styles.css';
import '../adapt-report-theme.css';
import './report.css';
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
const isRange = (t: Target): t is Exclude<Target, number> =>
  typeof t !== 'number';
const targetText = (t: Target) =>
  isRange(t) ? `${percent(t.min)} to ${percent(t.max)}` : percent(t);
const met = (m: Measure, r: Result) =>
  isRange(r.target)
    ? r.actual >= r.target.min && r.actual <= r.target.max
    : m.direction === 'above'
      ? r.actual >= r.target
      : r.actual <= r.target;
const direction = (m: Measure, r: Result) =>
  isRange(r.target)
    ? 'Within the range is the goal'
    : m.direction === 'above'
      ? 'Higher is better'
      : 'Lower is better';
const outcomeLabel = (m: Measure, r: Result) =>
  met(m, r) ? '✓ Target met' : 'Target not met';
const outcomeClass = (m: Measure, r: Result) => (met(m, r) ? 'met' : 'unmet');
const points = (n: number) => `${Math.abs(n).toFixed(2)} percentage points`;
function targetDifference({ actual, target }: Result) {
  if (!isRange(target))
    return actual === target
      ? 'Equal to the target.'
      : `${points(actual - target)} ${actual > target ? 'above' : 'below'} target.`;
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
    isRange(target) ? target.max : target,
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
let view: 'trend' | 'comparison' = 'trend';
let zoom = true;
let labels = false;
let actual = true;
let target = true;
let pattern: 'none' | 'diagonal' = 'none';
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
  view = params.get('view') === 'comparison' ? 'comparison' : 'trend';
  zoom = params.get('zoom') !== 'false';
  labels = params.get('labels') === 'true';
  actual = params.get('actual') !== 'false';
  target = params.get('target') !== 'false';
  pattern = params.get('pattern') === 'diagonal' ? 'diagonal' : 'none';
  renderedSearch = location.search;
}
function updateURL(mode: 'push' | 'replace' = 'replace') {
  const url = new URL(location.href);
  Object.entries({
    indicator: indicator.id,
    measure: measure.id,
    view,
    zoom: String(zoom),
    labels: String(labels),
    pattern,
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
  $('#share-status').textContent = '';
  const measureStatus = document.querySelector('#measure-share-status');
  if (measureStatus) measureStatus.textContent = '';
  $('#share-fallback').hidden = true;
}
function announceMeasure() {
  const result = currentResult();
  $('#report-status').textContent =
    `Measure ${measure.id}${result.age ? `, age ${result.age}` : ''}: ${measure.title}. ${percent(result.actual)} actual; ${met(measure, result) ? 'target met' : 'target not met'}. ${view === 'trend' ? 'Trend over time' : `${setup.year} comparison`} shown.`;
}
function updateSeriesStatus() {
  const notice = document.querySelector<HTMLElement>('#series-status');
  if (notice) {
    notice.hidden = actual || target;
    notice.textContent =
      actual || target
        ? ''
        : 'Both series are hidden. Use Chart display settings to show the actual or target series.';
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
function renderSetups() {
  $('#setup-panel').hidden = indicator.setups.length < 2;
  $('#setup-note').textContent = setup.note ?? '';
  $('#setup-nav').replaceChildren(
    ...indicator.setups.map((s) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = s.label;
      button.dataset.setup = s.id;
      button.setAttribute('aria-pressed', String(s.id === setup.id));
      button.onclick = () => {
        if (setup === s) return;
        setup = s;
        // Open on the measure that shows the range; otherwise keep the measure.
        const id = s.id === 'range' ? '6C' : measure.id;
        measure = s.measures.find((m) => m.id === id) ?? s.measures[0];
        age = 'all';
        normalizeAge();
        render();
        updateURL('push');
        $('#report-status').textContent =
          `${s.label}. Showing ${s.state}, FFY ${s.year}.`;
        $<HTMLButtonElement>(`[data-setup="${s.id}"]`).focus();
      };
      return button;
    }),
  );
}
function renderMeasure() {
  const result = currentResult();
  const { year } = setup;
  const settingsOpen =
    document.querySelector<HTMLDetailsElement>('.display-settings')?.open ??
    false;

  $('#measure-nav').replaceChildren();
  // A single-measure indicator has nothing to choose between.
  $('#measure-nav').hidden = setup.measures.length < 2;
  setup.measures.forEach((m) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${m.id} · ${m.shortTitle ?? m.title}`;
    button.setAttribute('aria-pressed', String(m.id === measure.id));
    button.onclick = () => {
      measure = m;
      renderMeasure();
      updateURL('push');
      announceMeasure();
      $<HTMLButtonElement>(
        `#measure-nav button[data-measure="${m.id}"]`,
      ).focus();
    };
    button.setAttribute('aria-controls', 'measure-content');
    button.dataset.measure = m.id;
    $('#measure-nav').append(button);
  });
  $('#age-panel').hidden = !targetsByAge();
  if (targetsByAge())
    renderAgeNav($('#age-nav'), ages, () => {
      renderMeasure();
      renderPopulation();
      announceMeasure();
    });
  const change = result.actual - result.previous;
  const changeText =
    change === 0
      ? `The rate was unchanged from FFY ${year - 1}.`
      : `The rate ${change > 0 ? 'increased' : 'decreased'} by ${points(change)} from ${percent(result.previous)} in FFY ${year - 1}.`;
  const name = `${measure.shortTitle ?? measure.title}${result.age ? `, age ${result.age}` : ''}`;
  const { baseline } = result;
  const baselineDifference = result.actual - baseline.value;
  const baselineText = `The FFY ${year} result is ${baselineDifference === 0 ? 'equal to' : `${points(baselineDifference)} ${baselineDifference > 0 ? 'above' : 'below'}`} the ${baseline.year} baseline of ${percent(baseline.value)}.`;
  const rangeTarget = isRange(result.target);
  $('#measure-content').innerHTML = `
    <div class="measure-title"><h3>${measure.title}${result.age ? `, age ${result.age}` : ''}</h3><span class="direction">${direction(measure, result)}</span></div>
    <div class="result-summary"><div class="badges"><span class="outcome ${outcomeClass(measure, result)}">${outcomeLabel(measure, result)}</span><span class="outcome ${result.slippage ? 'unmet' : 'neutral'}">${result.slippage ? 'Slippage' : 'No slippage'}</span></div><p><strong>${percent(result.actual)}</strong> actual · <strong>${targetText(result.target)}</strong> ${rangeTarget ? 'target range' : 'target'}</p><p>${targetDifference(result)} ${changeText}</p><p>${baselineText}</p></div>
    ${result.slippageExplanation ? `<details class="slippage"><summary>Why did performance slip?</summary><p>${setup.state}’s explanation:</p><blockquote>${result.slippageExplanation}</blockquote></details>` : ''}
    <div class="view-nav" role="group" aria-label="Chart view"><button type="button" data-view="trend" aria-controls="chart-stage" aria-pressed="${view === 'trend'}">Trend over time</button><button type="button" data-view="comparison" aria-controls="chart-stage" aria-pressed="${view === 'comparison'}">${year} comparison</button></div>
    <div class="measure-review-actions"><button type="button" id="measure-share">Copy link to this measure</button></div><p id="measure-share-status" role="status"></p>
    <p class="view-description">${view === 'trend' ? `Reported results and state targets from FFY ${baseline.year}. Targets after FFY ${year} are planned; results are not yet reported.` : rangeTarget ? 'Compare the previous year and the current result on the same percentage scale. The target range is marked on the current result.' : 'Compare the previous year, current target, and current result on the same percentage scale.'}</p>
    <p id="series-status" class="data-note" role="status" hidden></p>
    <div id="chart-stage"></div>
    <details class="display-settings" ${settingsOpen ? 'open' : ''}><summary>Chart display settings</summary><div class="settings-grid">
      ${view === 'trend' ? `<label><input type="checkbox" id="zoom" ${zoom ? 'checked' : ''}> Zoom Y-axis to data</label><label><input type="checkbox" id="labels" ${labels ? 'checked' : ''}> Show values on trend</label><label><input type="checkbox" id="actual" ${actual ? 'checked' : ''}> Show actual series</label><label><input type="checkbox" id="target" ${target ? 'checked' : ''}> Show target series</label>` : `<label for="pattern">Bar pattern<select id="pattern"><option value="none">Solid</option><option value="diagonal" ${pattern === 'diagonal' ? 'selected' : ''}>Diagonal lines</option></select></label>`}
    </div></details>
    <details class="reading-guide"><summary>How to read this measure</summary><p>${rangeTarget ? 'The goal is to stay within the range. A result meets the target when it is between the low and high values, including both.' : `${direction(measure, result)}. A result ${measure.direction === 'above' ? 'at or above' : 'at or below'} the target meets the target.`} Percentages describe ${lowerFirst(populationFor(result.age))}. ${count(result.count)} of ${count(result.total)} are included in this measure.</p><p>A percentage point is the difference between two percentages. A baseline is the reference year used to describe longer-term change.</p></details>`;
  const stage = $('#chart-stage');
  if (view === 'trend') {
    const chart = document.createElement(
      'a11y-target-line-chart',
    ) as A11yTargetLineChartElement;
    chart.chartTitle = `${name}: actual vs. target`;
    chart.config = {
      headingLevel: 4,
      valuePreset: 'percent',
      decimalPlaces: 2,
      axisDecimalPlaces: 1,
      positiveDirection: measure.direction,
      showSummary: false,
      showContext: false,
      showActions: true,
      showControls: false,
      showExplanation: true,
      showGlossary: false,
      dataView: 'dialog',
      initialZoomY: zoom,
      showActualValues: labels,
      showTargetValues: labels,
      fillActual: false,
      showActualLine: actual,
      showTargetLine: target,
      // Shade the band between the low and high ends of a range.
      fillTarget: rangeTarget,
      yAxisBaseMin: 0,
      yAxisBaseMax: 100,
      xAxisTitle: 'Federal fiscal year',
      yAxisTitle: 'Percent',
      autoPerPointMinWidth: false,
      dynamicMinWidth: false,
      minWidth: 560,
    };
    chart.messages = { dataAction: 'Data', closeData: 'Close' };
    chart.data = result.history;
    chart.baseline = {
      x: String(baseline.year),
      value: baseline.value,
      explanation: `${setup.state} selected FFY ${baseline.year} as the baseline year.`,
    };
    chart.addEventListener('a11y-target-line-chart-settings-change', () => {
      zoom = chart.config.initialZoomY ?? zoom;
      actual = chart.config.showActualLine ?? actual;
      target = chart.config.showTargetLine ?? target;
      $<HTMLInputElement>('#zoom').checked = zoom;
      $<HTMLInputElement>('#actual').checked = actual;
      $<HTMLInputElement>('#target').checked = target;
      updateSeriesStatus();
      updateURL();
    });
    stage.append(chart);
  } else {
    const chart = document.createElement(
      'a11y-bar-chart',
    ) as A11yBarChartElement;
    chart.chartTitle = `${name}: rate comparison`;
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
      showGlossary: false,
      showDetails: false,
      showExport: false,
      dataView: 'dialog',
    };
    chart.data = [
      {
        id: 'previous',
        label: `FFY ${year - 1} actual`,
        value: result.previous,
      },
      // A single target is its own bar; a range is marked on the result's bar.
      ...(isRange(result.target)
        ? []
        : [
            {
              id: 'target',
              label: `FFY ${year} target`,
              value: result.target,
            },
          ]),
      {
        id: 'actual',
        label: `FFY ${year} actual`,
        value: result.actual,
        ...(isRange(result.target) ? { target: result.target } : {}),
      },
    ];
    chart.messages = {
      showData: 'Data',
      countHeader: 'Rate',
      categoryHeader: 'Reporting period',
      scaleShared: 'Bars use a percentage scale from 0% to {maximum}%',
    };
    chart.explanation = `<p>${percent(result.actual)} in FFY ${year}, compared with a target${rangeTarget ? ' range' : ''} of ${targetText(result.target)}. ${direction(measure, result)}. The target was ${met(measure, result) ? 'met' : 'not met'}. ${changeText}</p>`;
    chart.formatValue = ({ value }) => percent(value);
    chart.theme = { patternType: pattern };
    stage.append(chart);
  }
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(
    (button) =>
      (button.onclick = () => {
        view = button.dataset.view as typeof view;
        renderMeasure();
        updateURL('push');
        announceMeasure();
        $<HTMLButtonElement>(`[data-view="${view}"]`).focus();
      }),
  );
  const updateSettings = () => {
    if (view === 'trend') {
      zoom = $<HTMLInputElement>('#zoom').checked;
      labels = $<HTMLInputElement>('#labels').checked;
      actual = $<HTMLInputElement>('#actual').checked;
      target = $<HTMLInputElement>('#target').checked;
      const chart = $<A11yTargetLineChartElement>('#chart-stage a11y-target-line-chart');
      chart.config = {
        ...chart.config,
        initialZoomY: zoom,
        showActualValues: labels,
        showTargetValues: labels,
        showActualLine: actual,
        showTargetLine: target,
      };
    } else {
      pattern = $<HTMLSelectElement>('#pattern').value as typeof pattern;
      const chart = $<A11yBarChartElement>('#chart-stage a11y-bar-chart');
      chart.theme = {
        ...chart.theme,
        patternType: pattern,
      };
    }
    updateURL();
    updateSeriesStatus();
  };
  updateSeriesStatus();
  $('#measure-share').onclick = () => copyViewLink($('#measure-share-status'));
  ['zoom', 'labels', 'actual', 'target', 'pattern'].forEach((id) =>
    document
      .querySelector(`#${id}`)
      ?.addEventListener('change', updateSettings),
  );
}
function render() {
  document.title = `Indicator ${indicator.id}: ${indicator.title} · SPP/APR example report`;
  $('#report-context').textContent =
    `${setup.state} · IDEA Part B · FFY ${setup.year}`;
  $('#report-year').textContent = `Federal fiscal year ${setup.year}`;
  $('#footer-context').textContent =
    `SPP/APR example report · ${setup.state} Part B · FFY ${setup.year} · Illustrative data`;
  renderSetups();
  $('#indicator-nav').replaceChildren();
  indicators.forEach((i) => {
    const link = document.createElement('a');
    link.href = `?indicator=${i.id}`;
    link.innerHTML = `<span>${i.id.padStart(2, '0')}</span>${i.title}`;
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
    $('#indicator-nav').append(link);
  });
  $('#indicator-number').textContent = `Indicator ${indicator.id}`;
  $('#indicator-title').textContent = indicator.title;
  $('#indicator-description').textContent = indicator.description;
  $('#measurement-text').textContent = indicator.measurement;
  $('#overview').innerHTML = setup.measures
    .map((m) => {
      const heading =
        setup.measures.length === 1
          ? `FFY ${setup.year} result`
          : `Measure ${m.id}`;
      if (m.results.length > 1)
        return `<div class="summary-card"><span class="eyebrow">${heading}</span><p>${m.title}</p><ul class="age-results">${m.results
          .map(
            (r) =>
              `<li><span>Age ${r.age}</span> <strong>${percent(r.actual)}</strong> <span class="outcome ${outcomeClass(m, r)}">${outcomeLabel(m, r)}</span> <small>Target ${targetText(r.target)}</small></li>`,
          )
          .join('')}</ul><small>${direction(m, m.results[0])}</small></div>`;
      const [r] = m.results;
      return `<div class="summary-card"><span class="eyebrow">${heading}</span><strong>${percent(r.actual)}</strong><p>${m.title}</p><span class="outcome ${outcomeClass(m, r)}">${outcomeLabel(m, r)}</span><small>Target ${targetText(r.target)} · ${direction(m, r)}</small></div>`;
    })
    .join('');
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
    showDetails: true,
    dataView: 'dialog',
  };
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
      'Link copied. It includes your selections, chart view, and display settings.';
  } catch {
    status.textContent = 'Copy the link below to share this view.';
    $('#share-fallback').hidden = false;
    const input = $<HTMLInputElement>('#share-fallback input');
    input.value = location.href;
    input.select();
  }
}
$('#share').onclick = () => copyViewLink($('#share-status'));
$('#print').onclick = () => window.print();
window.addEventListener('popstate', () => {
  // Fragment links are native navigation: do not reload or steal their focus.
  if (location.search === renderedSearch) return;
  readURL();
  render();
  $('#indicator-title').focus();
});
document
  .querySelectorAll<HTMLAnchorElement>('a[href="#source-notes"]')
  .forEach((link) =>
    link.addEventListener('click', () => {
      $<HTMLDetailsElement>('#source-notes').open = true;
    }),
  );
readURL();
render();
