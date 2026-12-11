import { defineA11yStageFunnel, type A11yStageFunnelElement } from '@mzebley-aem/stage-funnel';
import '@mzebley-aem/stage-funnel/styles.css';
import { catalogs, content, type Locale } from './locales.js';
import './style.css';

// Fictional sample data shaped like the CIID Part C to Part B report guide,
// plus a dispute resolution pipeline with suppressed values.
defineA11yStageFunnel();
const STAGE_IDS = ['exiting', 'referred', 'eligible', 'participant'] as const;
const COUNTS = [298, 261, 259, 126];
const GROUPS = [[109, 99, 98, 51], [102, 89, 88, 45], [87, 73, 73, 30]];

const chart = (slot: string) => {
  const element = document.createElement('a11y-stage-funnel') as A11yStageFunnelElement;
  // Each chart sits under a `##` section heading on the docs page.
  element.setAttribute('heading-level', '3');
  document.getElementById(slot)!.append(element);
  return element;
};
const single = chart('funnel-single');
const compare = chart('funnel-compare');
const dispute = chart('funnel-dispute');
const status = document.getElementById('funnel-selection')!;

function stages(locale: Locale) {
  const text = content[locale];
  return STAGE_IDS.map((id, index) => ({
    id, label: text.stages[index]!, value: COUNTS[index]!,
    ...(id === 'exiting' ? { definition: `<p>${text.definitions[0]}</p>` } : {}),
    ...(id === 'referred' ? { lossLabel: text.lossReferred, reasons: text.reasons.map((label, i) => ({ id: `reason-${i}`, label, value: [12, 18, 3][i]! })) } : {}),
    ...(id === 'eligible' ? { definition: `<p>${text.definitions[1]}</p>` } : {}),
  }));
}

function render(locale: Locale) {
  const text = content[locale];
  const shared = { locale, messages: catalogs[locale], unitLabel: text.unit };
  Object.assign(single, shared, { chartTitle: text.singleTitle, data: stages(locale), config: { selectable: true, locale } });
  Object.assign(compare, shared, {
    chartTitle: text.compareTitle, data: stages(locale).map(({ reasons: _reasons, ...stage }) => stage), allLabel: text.all,
    config: { mode: 'comparison', minimumGroupSize: 30, locale },
    groups: GROUPS.map((values, g) => ({ id: `group-${g}`, label: text.groups[g]!, values: Object.fromEntries(STAGE_IDS.map((id, i) => [id, values[i]!])) })),
  });
  // Readers' screen readers switch pronunciation with the chart's language.
  for (const element of [single, compare]) element.lang = locale.slice(0, 2);
}

Object.assign(dispute, {
  chartTitle: 'Written complaints, from filing to decision',
  unitLabel: { one: 'complaint', other: 'complaints' },
  suppressed: true,
  data: [
    { id: 'filed', label: 'Complaints filed', value: 214 },
    { id: 'investigated', label: 'Investigated', value: 171, lossLabel: 'Withdrawn or dismissed',
      reasons: [{ id: 'withdrawn', label: 'Withdrawn by the filer', value: 29 }, { id: 'dismissed', label: 'Dismissed', value: 0 }] },
    { id: 'report', label: 'Report issued', value: 0 },
    { id: 'timely', label: 'Report issued on time', value: 152 },
  ],
  dataNote: '<p>Report issued is suppressed in this example to show how the chart protects the losses next to it.</p>',
});

const select = document.querySelector<HTMLSelectElement>('#funnel-locale')!;
select.addEventListener('change', () => render(select.value as Locale));
single.addEventListener('a11y-stage-funnel-stage-change', (event: Event) => {
  const { stage } = (event as CustomEvent<{ stageId: string | null; stage: { label: string } | null }>).detail;
  status.textContent = stage ? `The page heard: ${stage.label}.` : 'The page heard: no stage selected.';
});
render('en-US');
