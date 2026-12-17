/**
 * Status badges. The reports write their own with the `outcome` classes; this
 * applies the same ones to the line chart's data table and tooltip, which
 * render the status as text.
 */
const badgeClass = (label: string) =>
  label.startsWith('Target met')
    ? 'met'
    : label.startsWith('Target not met')
      ? 'unmet'
      : 'neutral';

function addBadges(chart: Element) {
  for (const status of chart.querySelectorAll('.perf-tooltip__status:not(.outcome)'))
    status.classList.add('outcome', badgeClass(status.textContent!.trim()));
  // Year, actual, target, target outcome.
  for (const cell of chart.querySelectorAll(
    '.a11y-target-line-chart__table tbody td:nth-child(4):not(:has(.outcome))',
  )) {
    const badge = document.createElement('span');
    const label = cell.textContent!.trim();
    badge.className = `outcome ${badgeClass(label)}`;
    badge.textContent = label;
    cell.replaceChildren(badge);
  }
}

/** Keep badges in place as the chart redraws its table and tooltip. */
export function badgeChart(chart: Element) {
  addBadges(chart);
  new MutationObserver(() => addBadges(chart)).observe(chart, {
    childList: true,
    subtree: true,
  });
}
