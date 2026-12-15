import { afterEach, describe, expect, it, vi } from 'vitest';
import { A11yStageFunnelElement, buildStageFunnelCsv, buildStageFunnelModel, defineA11yStageFunnel, type A11yStageFunnelStage } from '../src/index.js';

defineA11yStageFunnel();
afterEach(() => document.body.replaceChildren());
const settle = async () => { for (let i = 0; i < 4; i += 1) await Promise.resolve(); };
const children = { one: 'child', other: 'children' };
const stages = (): A11yStageFunnelStage[] => [
  { id: 'exiting', label: 'Exiting Part C', value: 298, definition: '<p>Children leaving early intervention.</p>' },
  { id: 'referred', label: 'Referred to Part B', value: 261, lossLabel: 'Not referred',
    reasons: [{ id: 'moved', label: 'Moved out of state', value: 12 }, { id: 'declined', label: 'Parent declined', value: 18 }] },
  { id: 'eligible', label: 'Found eligible', value: 259 },
  { id: 'participant', label: 'Part B participants', value: 126 }
];
async function mount(setup: (chart: A11yStageFunnelElement) => void = () => {}) {
  const chart = new A11yStageFunnelElement();
  chart.chartTitle = 'Part C to Part B';
  chart.data = stages();
  chart.unitLabel = children;
  setup(chart);
  document.body.append(chart);
  await settle();
  return chart;
}
const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('single mode', () => {
  it('leads with the summary, then one list item per stage that starts with the stage', async () => {
    const chart = await mount();
    const section = chart.querySelector('section')!;
    const order = Array.from(section.children).map(node => node.className.replace('a11y-stage-funnel__', ''));
    expect(order.slice(0, 4)).toEqual(['title', 'summary', 'visual', 'toolbar']);
    expect(text(chart.querySelector('.a11y-stage-funnel__summary'))).toBe(buildStageFunnelModel(stages(), { unitLabel: children }).summary);
    const list = chart.querySelector('ol.a11y-stage-funnel__stages')!;
    expect(list.getAttribute('role')).toBe('list');
    const items = Array.from(list.children);
    expect(items).toHaveLength(4);
    expect(text(items[0]!.querySelector('.a11y-stage-funnel__stage-label'))).toBe('Exiting Part C');
    expect(text(items[1]!.querySelector('.a11y-stage-funnel__figures'))).toBe('261 children, 88% of the 298 at the start');
    expect(text(items[0]!.querySelector('.a11y-stage-funnel__figures'))).toBe('298 children, Starting group');
  });

  it('closes each stage with the loss to the next one and marks the biggest in words', async () => {
    const chart = await mount();
    const losses = Array.from(chart.querySelectorAll('.a11y-stage-funnel__loss'));
    expect(losses).toHaveLength(3);
    expect(text(losses[0]!.querySelector('.a11y-stage-funnel__loss-line > span:last-child'))).toBe('Not referred: 37 children, 12% of the 298 at Exiting Part C.');
    const biggest = chart.querySelector('[data-biggest]')!;
    expect(text(biggest.querySelector('.a11y-stage-funnel__loss-line > span:last-child'))).toMatch(/^Biggest loss\. Did not continue after Found eligible: 133 children/);
    expect(biggest.querySelector('.a11y-stage-funnel__loss-glyph')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('hides bars from assistive technology and sizes them from the model', async () => {
    const chart = await mount();
    const bars = Array.from(chart.querySelectorAll<HTMLElement>('.a11y-stage-funnel__stages .a11y-stage-funnel__bar'));
    expect(bars.every(bar => bar.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(bars.map(bar => bar.querySelector<HTMLElement>('.a11y-stage-funnel__fill')!.style.width)).toEqual(
      buildStageFunnelModel(stages()).stages.map(stage => `${stage.ratio * 100}%`));
  });

  it('keeps the data table, visible text and CSV in agreement', async () => {
    const chart = await mount(c => { c.config = { dataView: 'inline' }; });
    const rows = Array.from(chart.querySelectorAll('.a11y-stage-funnel__inline-data tbody tr'))
      .map(row => Array.from(row.children).map(cell => cell.textContent).join(','));
    const csv = buildStageFunnelCsv(buildStageFunnelModel(stages(), { unitLabel: children })).split('\r\n').slice(1);
    expect(rows).toEqual(csv);
    expect(text(chart.querySelector('.a11y-stage-funnel__rounding-note'))).toBe('Percentages are rounded, so they may not add up exactly.');
  });
});

describe('reasons', () => {
  it('opens reasons inline with a labelled disclosure and keeps the state across updates', async () => {
    const chart = await mount();
    const button = chart.querySelector<HTMLButtonElement>('.a11y-stage-funnel__reasons-toggle')!;
    expect(text(button)).toBe('Reasons: Not referred');
    const list = chart.querySelector<HTMLElement>(`#${button.getAttribute('aria-controls')}`)!;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(list.hidden).toBe(true);
    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(Array.from(list.children).map(text)).toEqual(['Moved out of state: 12 children, 32% of these 37.', 'Parent declined: 18 children, 49% of these 37.']);
    expect(text(chart.querySelector('.a11y-stage-funnel__reasons-note'))).toBe('Reasons recorded for 30 of 37.');
    button.focus();
    chart.subtitle = 'Updated';
    await settle();
    const again = chart.querySelector<HTMLButtonElement>('.a11y-stage-funnel__reasons-toggle')!;
    expect(again.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(again);
  });

  it('can turn reasons off', async () => {
    const chart = await mount(c => { c.config = { showReasons: false }; });
    expect(chart.querySelector('.a11y-stage-funnel__reasons-toggle')).toBeNull();
  });
});

describe('stage selection', () => {
  it('is off by default and shows plain text labels', async () => {
    const chart = await mount();
    expect(chart.querySelector('input[type=radio]')).toBeNull();
  });

  it('uses one native radio group with a no-selection option and a visible legend', async () => {
    const chart = await mount(c => { c.config = { selectable: true }; });
    const fieldset = chart.querySelector('fieldset')!;
    expect(text(fieldset.querySelector('legend'))).toBe('Choose a stage');
    const radios = Array.from(fieldset.querySelectorAll<HTMLInputElement>('input[type=radio]'));
    expect(radios.map(radio => radio.value)).toEqual(['', 'exiting', 'referred', 'eligible', 'participant']);
    expect(new Set(radios.map(radio => radio.name)).size).toBe(1);
    expect(radios[0]!.checked).toBe(true);
    expect(text(radios[2]!.closest('label'))).toBe('Referred to Part B');
  });

  it('changes the chart itself, emits stage-change and announces the selected stage', async () => {
    const chart = await mount(c => { c.config = { selectable: true }; });
    const changed = vi.fn();
    chart.addEventListener('a11y-stage-funnel-stage-change', changed);
    const radio = chart.querySelector<HTMLInputElement>('input[value=eligible]')!;
    radio.focus();
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);
    expect((changed.mock.calls[0]![0] as CustomEvent).detail).toEqual({ stageId: 'eligible', stage: stages()[2] });
    expect(chart.selectedStageId).toBe('eligible');
    expect(chart.getAttribute('selected-stage')).toBe('eligible');
    const item = chart.querySelector('[data-stage-id=eligible]')!;
    expect(item.hasAttribute('data-selected')).toBe(true);
    expect(text(item.querySelector('.a11y-stage-funnel__selected-badge'))).toBe('✓ Selected');
    expect(item.querySelector('.a11y-stage-funnel__selected-badge')!.getAttribute('aria-hidden')).toBe('true');
    const sentence = 'Selected stage. Found eligible: 259 children, 87% of the 298 at the start.';
    expect(text(chart.querySelector('.a11y-stage-funnel__selected-summary'))).toBe(sentence);
    await settle();
    expect(chart.querySelector('[role=status]')!.textContent).toBe(sentence);
    expect(document.activeElement).toBe(chart.querySelector('input[value=eligible]'));
  });

  it('clears the selection from the no-selection option', async () => {
    const chart = await mount(c => { c.config = { selectable: true }; c.selectedStageId = 'referred'; });
    const changed = vi.fn();
    chart.addEventListener('a11y-stage-funnel-stage-change', changed);
    const none = chart.querySelector<HTMLInputElement>('input[value=""]')!;
    none.checked = true;
    none.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect((changed.mock.calls[0]![0] as CustomEvent).detail).toEqual({ stageId: null, stage: null });
    expect(chart.querySelector('.a11y-stage-funnel__selected-summary')).toBeNull();
    await settle();
    expect(chart.querySelector('[role=status]')!.textContent).toBe('No stage selected');
  });

  it('shows a selection set by the host as readable text without radios', async () => {
    const chart = await mount(c => { c.selectedStageId = 'referred'; });
    const badge = chart.querySelector('[data-stage-id=referred] .a11y-stage-funnel__selected-badge')!;
    expect(badge.getAttribute('aria-hidden')).toBeNull();
  });
});

describe('suppression and errors', () => {
  it('never renders a suppressed count or anything that reveals it', async () => {
    const data = stages();
    data[2]!.value = 0;
    const chart = await mount(c => { c.data = data; c.suppressed = true; c.config = { dataView: 'inline' }; });
    expect(chart.textContent).not.toMatch(/\b259\b|\b133\b/);
    expect(chart.data[2]!.value).toBeNull();
  });

  it('shows validation errors as an alert and emits an error event', async () => {
    const errors = vi.fn();
    const chart = new A11yStageFunnelElement();
    chart.addEventListener('a11y-stage-funnel-error', errors);
    document.body.append(chart);
    chart.data = [{ id: 'a', label: 'A', value: 1 }, { id: 'b', label: 'B', value: 2 }];
    await settle();
    expect(chart.querySelector('[role=alert]')!.textContent).toBe('B is larger than A. Each stage must be part of the stage before it.');
    expect(errors).toHaveBeenCalledWith(expect.objectContaining({ detail: expect.objectContaining({ code: 'validationStageIncrease' }) }));
  });
});

describe('comparison mode', () => {
  const groups = [
    { id: 'dd', label: 'Developmental delay', values: { exiting: 109, referred: 99, eligible: 98, participant: 51 } },
    { id: 'dx', label: 'Diagnosed condition', values: { exiting: 87, referred: 73, eligible: 73, participant: 30 } }
  ];
  it('renders a real table and a narrow layout from the same model', async () => {
    const chart = await mount(c => { c.groups = groups; c.allLabel = 'All children'; c.config = { mode: 'comparison' }; });
    const table = chart.querySelector('.a11y-stage-funnel__compare-table')!;
    expect(Array.from(table.querySelectorAll('tbody th[scope=row]')).map(text)).toEqual(['All children', 'Developmental delay', 'Diagnosed condition']);
    expect(text(table.querySelector('tbody tr:last-child td:last-child'))).toBe('3034% of 87');
    const blocks = chart.querySelectorAll('.a11y-stage-funnel__compare-narrow > li');
    expect(blocks).toHaveLength(3);
    expect(text(blocks[2]!.querySelector('.a11y-stage-funnel__group-sentence'))).toBe('Diagnosed condition: 30 of 87 children reached Part B participants (34%).');
    expect(chart.querySelector('fieldset')).toBeNull();
  });
});

describe('public contract', () => {
  it('fires ready once and data-change with defensive copies', async () => {
    const ready = vi.fn();
    const changed = vi.fn();
    const chart = new A11yStageFunnelElement();
    chart.addEventListener('a11y-stage-funnel-ready', ready);
    chart.addEventListener('a11y-stage-funnel-data-change', changed);
    chart.data = stages();
    document.body.append(chart);
    await settle();
    expect(ready).toHaveBeenCalledTimes(1);
    const next = stages();
    next[3]!.value = 120;
    chart.data = next;
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);
    const detail = (changed.mock.calls[0]![0] as CustomEvent).detail;
    detail.data[0].value = 1;
    expect(chart.data[0]!.value).toBe(298);
    chart.data = next;
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('lets a valid data-view attribute win over config', async () => {
    const chart = await mount(c => { c.config = { dataView: 'dialog' }; c.setAttribute('data-view', 'inline'); });
    expect(chart.querySelector('details.a11y-stage-funnel__inline-data')).not.toBeNull();
    chart.setAttribute('data-view', 'bogus');
    await settle();
    expect(chart.querySelector('details.a11y-stage-funnel__inline-data')).toBeNull();
  });

  it('opens and closes the explanation and glossary, keeping state across renders', async () => {
    const chart = await mount();
    const explain = chart.querySelector<HTMLButtonElement>('[data-focus-key=explanation]')!;
    explain.click();
    const glossary = chart.querySelector<HTMLButtonElement>('[data-focus-key=glossary]')!;
    glossary.click();
    chart.subtitle = 'Again';
    await settle();
    expect(chart.querySelector('[data-focus-key=explanation]')!.getAttribute('aria-expanded')).toBe('true');
    expect(chart.querySelector('[data-focus-key=glossary]')!.getAttribute('aria-expanded')).toBe('true');
    expect(text(chart.querySelector('.a11y-stage-funnel__definition'))).toBe('Children leaving early intervention.');
  });

  it('reports invalid messages JSON and recovers', async () => {
    const chart = await mount();
    chart.setAttribute('messages', '{bad');
    await settle();
    expect(text(chart.querySelector('[role=alert]'))).toBe('The messages setting is not valid JSON. Correct it and try again.');
    chart.setAttribute('messages', '{"chooseStage":"Pick one"}');
    await settle();
    expect(chart.querySelector('[role=alert]')).toBeNull();
  });
});

describe('review fixes: live region, DOM IDs, focus keys', () => {
  it('clears an announced count when the stage is later suppressed, even with announcements off', async () => {
    const chart = await mount(c => { c.config = { selectable: true }; });
    const radio = chart.querySelector<HTMLInputElement>('input[value=eligible]')!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(chart.querySelector('[role=status]')!.textContent).toContain('259');
    const data = stages();
    data[2]!.value = 0;
    chart.config = { selectable: true, announceChanges: false };
    chart.data = data;
    chart.suppressed = true;
    await settle();
    expect(chart.textContent).not.toMatch(/\b259\b/);
    expect(chart.querySelector('[role=status]')!.textContent).toBe('');
  });

  it('cancels a pending announcement when the chart renders again', async () => {
    const chart = await mount(c => { c.config = { selectable: true }; });
    const radio = chart.querySelector<HTMLInputElement>('input[value=eligible]')!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    chart.data = [{ id: 'a', label: 'A', value: 1 }, { id: 'b', label: 'B', value: 2 }];
    await settle();
    expect(chart.querySelector('[role=status]')!.textContent).toBe('');
  });

  it('gives ARIA targets whitespace-free IDs even when data IDs contain spaces', async () => {
    const data = stages().map(stage => ({ ...stage, id: `${stage.id} x`,
      ...(stage.reasons ? { reasons: stage.reasons.map(reason => ({ ...reason, id: `${reason.id} y`, definition: '<p>D</p>' })) } : {}) }));
    const chart = await mount(c => { c.data = data; });
    for (const control of chart.querySelectorAll('[aria-controls]')) {
      for (const id of control.getAttribute('aria-controls')!.split(' ')) expect(chart.querySelector(`[id="${id}"]`)).not.toBeNull();
      expect(control.getAttribute('aria-controls')).not.toMatch(/ x\b| y\b/);
    }
  });

  it('keeps focus on a stage whose ID is "none"', async () => {
    const data = stages();
    data[1]!.id = 'none';
    const chart = await mount(c => { c.data = data; c.config = { selectable: true }; });
    const radio = chart.querySelector<HTMLInputElement>('input[value=none]')!;
    radio.focus();
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(document.activeElement).toBe(chart.querySelector('input[value=none]'));
  });

  it('marks funnels with more than five stages so comparison switches layouts sooner', async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, label: `Stage ${i}`, value: 100 - i }));
    const chart = await mount(c => { c.data = many; });
    expect(chart.querySelector('section')!.hasAttribute('data-many-stages')).toBe(true);
  });
});

describe('second review: focus in authored content and listener updates', () => {
  it('returns focus to an authored link after a rerender', async () => {
    const chart = await mount(c => { c.context = '<p>See <a href="#one">one</a> and <a href="#two">two</a>.</p>'; });
    chart.querySelector<HTMLAnchorElement>('a[href="#two"]')!.focus();
    chart.subtitle = 'Updated';
    await settle();
    expect(document.activeElement).toBe(chart.querySelector('a[href="#two"]'));
    chart.context = '<p>See <a href="#one">one</a>.</p>';
    await settle();
    expect(document.activeElement).toBe(chart.querySelector('a[href="#one"]'));
  });

  it('keeps data changes made by a ready listener pending for the next render', async () => {
    const changed = vi.fn();
    const chart = new A11yStageFunnelElement();
    chart.addEventListener('a11y-stage-funnel-data-change', changed);
    chart.addEventListener('a11y-stage-funnel-ready', () => { const next = stages(); next[3]!.value = 100; chart.data = next; }, { once: true });
    chart.data = stages();
    document.body.append(chart);
    await settle();
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(chart.querySelector('.a11y-stage-funnel__summary')!.textContent).toContain('Part B participants: 100,');
  });
});
