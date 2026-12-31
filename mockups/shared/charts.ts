/** Chart setup shared by the reports, so that their charts look and read alike. */
import type { A11yTargetLineChartConfig } from '@mzebley-aem/target-line-chart';
import type { A11yBarChartConfig, A11yBarChartElement } from '@mzebley-aem/bar-chart';

export type Target = number | { min: number; max: number } | null;

export const percent = (n: number) => `${n.toFixed(2)}%`;
export const isRange = (t: Target): t is { min: number; max: number } =>
  t !== null && typeof t !== 'number';

/** 0–100% for most rates; a smaller round maximum when every value is under 10%. */
export function comparisonMaximum(actual: number, previous: number, target: Target) {
  const highest = Math.max(actual, previous, isRange(target) ? target.max : (target ?? 0));
  return highest >= 10 ? 100 : [0.5, 1, 2, 5, 10].find((maximum) => maximum > highest)!;
}

/** Every data window uses the same title and button names. */
const barMessages = { showData: 'Data', dataDialogTitle: 'Chart data' };

export const trendConfig: A11yTargetLineChartConfig = {
  headingLevel: 4,
  valuePreset: 'percent',
  decimalPlaces: 2,
  axisDecimalPlaces: 1,
  showSummary: false,
  showContext: false,
  showActions: true,
  showControls: false,
  showExplanation: true,
  showGlossary: false,
  dataView: 'dialog',
  fillActual: false,
  fillTarget: false,
  yAxisBaseMin: 0,
  yAxisBaseMax: 100,
  xAxisTitle: 'Federal fiscal year',
  yAxisTitle: 'Percent',
  autoPerPointMinWidth: false,
  dynamicMinWidth: false,
  minWidth: 560,
};
/** Use the report's own status words in the chart's table and tooltip. */
export const trendMessages = (hasTarget: boolean) => ({
  dataAction: 'Data',
  closeData: 'Close',
  targetOutcome: 'Status',
  outcomeMetEqual: 'Target met',
  // With a target set, only a year without a result has no outcome.
  outcomeUnavailable: hasTarget ? 'No result yet' : 'No target set',
});

export const categoryConfig: A11yBarChartConfig = {
  headingLevel: 4,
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
export const categoryMessages = barMessages;

export interface RateComparison {
  title: string;
  year: number;
  previous: number;
  actual: number;
  target: Target;
  /** The count and total behind this year's rate, for the glossary. */
  actualDefinition: string;
  explanation: string;
}
/** The prior year, the target, and the current year on one percentage scale. */
export function showRateComparison(container: HTMLElement, rates: RateComparison) {
  const { title, year, previous, actual, target } = rates;
  const rangeTarget = isRange(target);
  const chart = document.createElement('a11y-bar-chart') as A11yBarChartElement;
  chart.chartTitle = title;
  chart.config = {
    headingLevel: 4,
    scaleMode: 'largest',
    scaleMaximum: comparisonMaximum(actual, previous, target),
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
    // The chart's CSV always has share and total columns, which rates do not
    // have. The trend chart's CSV includes these rates.
    showExport: false,
    dataView: 'dialog',
  };
  chart.data = [
    {
      id: 'previous',
      label: `Previous Year Performance (${year - 1})`,
      value: previous,
      definition: 'The rate the state reported for the year before.',
    },
    // A single target is its own bar; a range is marked on the result's bar.
    ...(rangeTarget
      ? []
      : [
          {
            id: 'target',
            label: `Current Year (${year}) Target`,
            value: target,
            definition: 'The rate the state aimed to reach this year.',
          },
        ]),
    {
      id: 'actual',
      label: `Current Year Performance (${year})`,
      value: actual,
      definition: `${rates.actualDefinition}${rangeTarget ? ' The marked band is the target range.' : ''}`,
      ...(rangeTarget ? { target } : {}),
    },
  ];
  chart.messages = {
    ...barMessages,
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
  chart.explanation = `<p>${rates.explanation}</p>`;
  chart.formatValue = ({ value }) => percent(value);
  container.classList.toggle('has-target-bar', typeof target === 'number');
  container.replaceChildren(chart);
}
