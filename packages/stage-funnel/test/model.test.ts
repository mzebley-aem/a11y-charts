import { describe, expect, it } from 'vitest';
import { buildStageFunnelModel, buildStageFunnelCsv, resolveConfig, type A11yStageFunnelStage } from '../src/core.js';

const children = { one: 'child', other: 'children' };
const ciid = (): A11yStageFunnelStage[] => [
  { id: 'exiting', label: 'Exiting Part C', value: 298 },
  { id: 'referred', label: 'Referred to Part B', value: 261, lossLabel: 'Not referred',
    reasons: [{ id: 'moved', label: 'Moved out of state', value: 12 }, { id: 'declined', label: 'Parent declined', value: 18 }] },
  { id: 'eligible', label: 'Found eligible', value: 259 },
  { id: 'participant', label: 'Part B participants', value: 126 }
];

describe('canonical sentences', () => {
  it('leads with the end-to-end answer and names the biggest loss with its base', () => {
    const model = buildStageFunnelModel(ciid(), { unitLabel: children });
    expect(model.error).toBeNull();
    expect(model.summary).toBe(
      'Exiting Part C: 298 children at the start. ' +
      'Part B participants: 126 children, 42% of the 298 at the start. ' +
      'Biggest loss: 133 children between Found eligible and Part B participants, 51% of the 259 at Found eligible.'
    );
  });

  it('writes one line per stage and per loss, naming every base', () => {
    const model = buildStageFunnelModel(ciid(), { unitLabel: children });
    expect(model.stages.map(stage => stage.sentence)).toEqual([
      'Exiting Part C: 298 children at the start.',
      'Referred to Part B: 261 children, 88% of the 298 at the start.',
      'Found eligible: 259 children, 87% of the 298 at the start.',
      'Part B participants: 126 children, 42% of the 298 at the start.'
    ]);
    expect(model.stages.map(stage => stage.lossToNext?.sentence ?? null)).toEqual([
      'Not referred: 37 children, 12% of the 298 at Exiting Part C.',
      'Did not continue after Referred to Part B: 2 children, 1% of the 261 at that stage.',
      'Biggest loss. Did not continue after Found eligible: 133 children, 51% of the 259 at that stage.',
      null
    ]);
  });

  it('never uses analyst words or bare percentages in default text', () => {
    const model = buildStageFunnelModel(ciid(), { unitLabel: children });
    const text = [model.summary, ...model.stages.flatMap(s => [s.sentence, s.lossToNext?.sentence ?? ''])].join(' ');
    expect(text).not.toMatch(/conversion|drop-off|attrition|funnel|\brate\b|cohort|percentage point/i);
    for (const match of text.matchAll(/\d+%/g)) {
      expect(text.slice(match.index! + match[0].length, match.index! + match[0].length + 8)).toMatch(/^ of the /);
    }
  });

  it('omits the counting noun when no unit label is given', () => {
    const model = buildStageFunnelModel(ciid());
    expect(model.stages[0]!.sentence).toBe('Exiting Part C: 298 at the start.');
    expect(model.stages[1]!.sentence).toBe('Referred to Part B: 261, 88% of the 298 at the start.');
  });

  it('chooses the counting noun with the locale plural rules', () => {
    const polish = { one: 'dziecko', few: 'dzieci (few)', many: 'dzieci (many)', other: 'dzieci (other)' };
    const stages = [
      { id: 'a', label: 'A', value: 22 }, { id: 'b', label: 'B', value: 1 }
    ];
    const model = buildStageFunnelModel(stages, { unitLabel: polish, config: { locale: 'pl-PL' } });
    expect(model.stages[0]!.countText).toBe('22 dzieci (few)');
    expect(model.stages[1]!.countText).toBe('1 dziecko');
    expect(model.stages[0]!.lossToNext!.countText).toBe('21 dzieci (many)');
  });

  it('never rounds a nonzero share to 0% or a partial share to 100%', () => {
    const model = buildStageFunnelModel([
      { id: 'a', label: 'A', value: 1000 }, { id: 'b', label: 'B', value: 999 }, { id: 'c', label: 'C', value: 2 }
    ]);
    expect(model.stages[1]!.shareOfStartText).toBe('more than 99%');
    expect(model.stages[0]!.lossToNext!.shareOfPreviousText).toBe('less than 1%');
    expect(model.stages[2]!.shareOfStartText).toBe('less than 1%');
  });

  it('names ties for the biggest loss together', () => {
    const model = buildStageFunnelModel([
      { id: 'a', label: 'A', value: 100 }, { id: 'b', label: 'B', value: 80 }, { id: 'c', label: 'C', value: 60 }
    ]);
    expect(model.summary).toContain('Biggest loss, a tie at 20 each: between A and B and between B and C.');
    expect(model.stages.filter(s => s.lossToNext?.isBiggest)).toHaveLength(2);
  });

  it('says plainly when no stage is smaller than the one before', () => {
    const model = buildStageFunnelModel([{ id: 'a', label: 'A', value: 5 }, { id: 'b', label: 'B', value: 5 }]);
    expect(model.summary).toBe('A: 5 at the start. B: 5, 100% of the 5 at the start. Every stage has the same count.');
  });

  it('uses the selected stage line as its own sentence', () => {
    const model = buildStageFunnelModel(ciid(), { unitLabel: children, selectedStageId: 'eligible' });
    expect(model.selected?.sentence).toBe('Selected stage. Found eligible: 259 children, 87% of the 298 at the start.');
  });
});

describe('reasons', () => {
  it('gives each reason its share of the loss and says how many have a reason', () => {
    const loss = buildStageFunnelModel(ciid(), { unitLabel: children }).stages[0]!.lossToNext!;
    expect(loss.reasons.map(r => r.sentence)).toEqual([
      'Moved out of state: 12 children, 32% of these 37.',
      'Parent declined: 18 children, 49% of these 37.'
    ]);
    expect(loss.reasonsNote).toBe('Reasons recorded for 30 of 37.');
  });

  it('adds no note when reasons account for the whole loss, and never invents a remainder', () => {
    const stages = ciid();
    stages[1]!.reasons!.push({ id: 'other', label: 'Other', value: 7 });
    const loss = buildStageFunnelModel(stages).stages[0]!.lossToNext!;
    expect(loss.reasonsNote).toBe('');
    const partial = buildStageFunnelModel(ciid()).stages[0]!.lossToNext!;
    expect(partial.reasons.map(r => r.id)).toEqual(['moved', 'declined']);
  });

  it('rejects reasons that add up to more than their loss', () => {
    const stages = ciid();
    stages[1]!.reasons![0]!.value = 30;
    expect(buildStageFunnelModel(stages).errorCode).toBe('validationReasonsExceedLoss');
  });

  it('rejects reasons on the first stage, where nothing was lost yet', () => {
    const stages = ciid();
    stages[0]!.reasons = [{ id: 'x', label: 'X', value: 1 }];
    expect(buildStageFunnelModel(stages).errorCode).toBe('validationReasonsOnFirstStage');
  });
});

describe('validation', () => {
  it.each([
    ['not an array', null, 'validationInvalidData'],
    ['one stage', [{ id: 'a', label: 'A', value: 1 }], 'validationTooFewStages'],
    ['duplicate id', [{ id: 'a', label: 'A', value: 2 }, { id: 'a', label: 'B', value: 1 }], 'validationDuplicateId'],
    ['empty id', [{ id: ' ', label: 'A', value: 2 }, { id: 'b', label: 'B', value: 1 }], 'validationEmptyId'],
    ['negative', [{ id: 'a', label: 'A', value: -1 }, { id: 'b', label: 'B', value: 1 }], 'validationInvalidValue'],
    ['infinite', [{ id: 'a', label: 'A', value: Infinity }, { id: 'b', label: 'B', value: 1 }], 'validationInvalidValue'],
    ['no label', [{ id: 'a', label: '', value: 2 }, { id: 'b', label: 'B', value: 1 }], 'validationInvalidLabel'],
    ['growing stage', [{ id: 'a', label: 'A', value: 2 }, { id: 'b', label: 'B', value: 3 }], 'validationStageIncrease']
  ])('rejects %s', (_name, data, code) => {
    expect(buildStageFunnelModel(data as never).errorCode).toBe(code);
  });

  it('checks growth against every earlier reported stage, skipping gaps', () => {
    const model = buildStageFunnelModel([
      { id: 'a', label: 'A', value: 10 }, { id: 'b', label: 'B', value: null }, { id: 'c', label: 'C', value: 11 }
    ]);
    expect(model.errorCode).toBe('validationStageIncrease');
  });

  it('rejects an unknown selected stage', () => {
    expect(buildStageFunnelModel(ciid(), { selectedStageId: 'nope' }).errorCode).toBe('validationInvalidSelection');
  });

  it('resolves defaults with whole-number percentages', () => {
    const config = resolveConfig({ mode: 'bogus' as never, percentageDecimals: -1 });
    expect(config.mode).toBe('single');
    expect(config.percentageDecimals).toBe(0);
    expect(config.selectable).toBe(false);
    expect(config.showReasons).toBe(true);
  });
});

describe('missing values', () => {
  it('marks a missing stage and the losses on both sides as unavailable', () => {
    const stages = ciid();
    stages[2]!.value = null;
    const model = buildStageFunnelModel(stages, { unitLabel: children });
    expect(model.error).toBeNull();
    expect(model.stages[2]!.sentence).toBe('Found eligible: not reported.');
    expect(model.stages[1]!.lossToNext!.status).toBe('missing');
    expect(model.stages[2]!.lossToNext!.status).toBe('missing');
    expect(model.stages[1]!.lossToNext!.sentence).toBe('Did not continue after Referred to Part B: not available, because a count is not reported.');
    expect(model.summary).toContain('Part B participants: 126 children, 42% of the 298 at the start.');
    expect(model.summary).toContain('Biggest loss: 37 children between Exiting Part C and Referred to Part B');
    expect(model.summary).toContain('Losses next to values that are not reported are left out.');
  });

  it('gives a cautious summary when the start is missing', () => {
    const stages = ciid();
    stages[0]!.value = null;
    const model = buildStageFunnelModel(stages);
    expect(model.summary.startsWith('Exiting Part C: not reported. Part B participants: 126. The share reaching Part B participants is not available.')).toBe(true);
    expect(model.stages[1]!.shareOfStart).toBeNull();
  });
});

describe('suppression never leaks a protected value', () => {
  const suppressedMiddle = () => {
    const stages = ciid();
    stages[2]!.value = 0;
    return buildStageFunnelModel(stages, { suppressed: true, unitLabel: children });
  };

  it('does not treat a suppressed zero as growth', () => {
    const stages = ciid();
    stages[1]!.value = 0;
    expect(buildStageFunnelModel(stages, { suppressed: true }).error).toBeNull();
  });

  it('suppresses the stage, its share and both neighbouring losses', () => {
    const model = suppressedMiddle();
    const eligible = model.stages[2]!;
    expect(eligible.status).toBe('suppressed');
    expect(eligible.value).toBeNull();
    expect(eligible.shareOfStart).toBeNull();
    expect(eligible.ratio).toBe(0);
    for (const loss of [model.stages[1]!.lossToNext!, eligible.lossToNext!]) {
      expect(loss.status).toBe('suppressed');
      expect(loss.count).toBeNull();
      expect(loss.shareOfPrevious).toBeNull();
    }
    const everything = JSON.stringify(model) + buildStageFunnelCsv(model);
    expect(everything).not.toMatch(/\b259\b|\b133\b|\b(?:2)\b children/);
  });

  it('leaves suppressed losses out of the biggest-loss ranking and says so', () => {
    const model = suppressedMiddle();
    expect(model.summary).toContain('Biggest loss: 37 children between Exiting Part C and Referred to Part B');
    expect(model.summary).toContain('Losses next to suppressed values are left out.');
  });

  it('suppresses the overall share when either end is suppressed, without hiding the reported end count', () => {
    const stages = ciid();
    stages[0]!.value = 0;
    const model = buildStageFunnelModel(stages, { suppressed: true, unitLabel: children });
    expect(model.overall).toBeNull();
    expect(model.stages[3]!.shareOfStart).toBeNull();
    expect(model.summary).toContain('Exiting Part C: suppressed.');
    expect(model.summary).toContain('Part B participants: 126 children.');
    expect(JSON.stringify(model)).not.toMatch(/\b298\b/);
  });

  it('scales bars without the suppressed start, so bar lengths reveal nothing', () => {
    const stages = ciid();
    stages[0]!.value = 0;
    const model = buildStageFunnelModel(stages, { suppressed: true });
    expect(model.stages.map(s => s.ratio)).toEqual([0, 1, 259 / 261, 126 / 261]);
  });

  it('hides the recorded total when any reason is suppressed, so the hidden one cannot be subtracted out', () => {
    const stages = ciid();
    stages[1]!.reasons!.push({ id: 'small', label: 'Small reason', value: 0 });
    const loss = buildStageFunnelModel(stages, { suppressed: true }).stages[0]!.lossToNext!;
    expect(loss.reasons[2]!.status).toBe('suppressed');
    expect(loss.reasons[2]!.sentence).toBe('Small reason: suppressed.');
    expect(loss.reasonsRecorded).toBeNull();
    expect(loss.reasonsNote).toBe('Some reasons are suppressed, so the number with a recorded reason is not shown.');
  });

  it('withholds reason shares when their loss is not available', () => {
    const stages = ciid();
    stages[0]!.value = 0;
    const loss = buildStageFunnelModel(stages, { suppressed: true }).stages[0]!.lossToNext!;
    expect(loss.reasons.every(r => r.shareOfLoss === null)).toBe(true);
    expect(loss.reasons[0]!.sentence).toBe('Moved out of state: 12.');
    expect(loss.reasonsNote).toBe('');
  });
});

describe('CSV', () => {
  it('writes readable headers, one row per stage, and reason rows under their loss', () => {
    const model = buildStageFunnelModel(ciid(), { unitLabel: children });
    const csv = buildStageFunnelCsv(model, { chartTitle: 'Part C to Part B' });
    expect(csv.split('\r\n')).toEqual([
      'Chart,Part C to Part B',
      'Stage,Count,Percent of the 298 at the start,Did not continue from the stage before,Percent of the stage before,Percent of those who did not continue',
      'Exiting Part C,298,100%,,,',
      'Referred to Part B,261,88%,37,12%,',
      'Reason for Not referred: Moved out of state,12,,,,32%',
      'Reason for Not referred: Parent declined,18,,,,49%',
      'Found eligible,259,87%,2,1%,',
      'Part B participants,126,42%,133,51%,'
    ]);
  });

  it('carries suppressed and missing status as words', () => {
    const stages = ciid();
    stages[2]!.value = 0;
    stages[3]!.value = null;
    const csv = buildStageFunnelCsv(buildStageFunnelModel(stages, { suppressed: true }));
    expect(csv).toContain('Found eligible,Suppressed,Suppressed,Suppressed,Suppressed,');
    // The loss into a missing stage is still suppressed when its other neighbour is suppressed.
    expect(csv).toContain('Part B participants,Not reported,Not available,Suppressed,Suppressed,');
  });

  it('neutralises spreadsheet formulas in labels', () => {
    const stages = ciid();
    stages[0]!.label = '=HYPERLINK("x")';
    expect(buildStageFunnelCsv(buildStageFunnelModel(stages))).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('review fixes: rounding, precision and formatting', () => {
  it('checks the formatted share, not the arithmetic, before printing 100%', () => {
    const model = buildStageFunnelModel([{ id: 'a', label: 'A', value: 200000 }, { id: 'b', label: 'B', value: 199999 }],
      { config: { percentageDecimals: 3 } });
    expect(model.stages[1]!.shareOfStartText).toBe('more than 99.999%');
  });

  it('accepts fractional reasons that exactly cover a fractional loss', () => {
    const model = buildStageFunnelModel([{ id: 'a', label: 'A', value: 0.7 },
      { id: 'b', label: 'B', value: 0.4, reasons: [{ id: 'r', label: 'R', value: 0.3 }] }], { config: { countDecimals: 1 } });
    expect(model.error).toBeNull();
    expect(model.stages[0]!.lossToNext!.reasonsNote).toBe('');
  });

  it('treats fractional losses that differ only by floating-point error as a tie', () => {
    const model = buildStageFunnelModel([{ id: 'a', label: 'A', value: 1 }, { id: 'b', label: 'B', value: 0.7 }, { id: 'c', label: 'C', value: 0.4 }],
      { config: { countDecimals: 1 } });
    expect(model.stages.filter(stage => stage.lossToNext?.isBiggest)).toHaveLength(2);
  });

  it('formats the starting share like every other share in the table and CSV', () => {
    const model = buildStageFunnelModel(ciid(), { config: { percentageDecimals: 2, locale: 'fr-FR' } });
    const csv = buildStageFunnelCsv(model);
    expect(csv.split('\r\n')[1]).toContain(model.stages[0]!.shareOfStartValueText);
    expect(model.stages[0]!.shareOfStartValueText).toBe(new Intl.NumberFormat('fr-FR', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(1));
    expect(csv).not.toMatch(/(^|,)100%(,|$)/m);
  });
});

describe('second review: keys, tolerances and comparison summaries', () => {
  const pair = (start: number, end: number) => ({ a: start, b: end });
  it('keeps a stage ID of __proto__ as an ordinary group key', () => {
    const data = [{ id: '__proto__', label: 'Start', value: 10 }, { id: 'end', label: 'End', value: 5 }];
    const groups = [JSON.parse('{"id":"g","label":"G","values":{"__proto__":4,"end":2}}'), { id: 'h', label: 'H', values: JSON.parse('{"__proto__":6,"end":3}') }];
    const model = buildStageFunnelModel(data, { groups, config: { mode: 'comparison' } });
    expect(model.error).toBeNull();
    expect(model.comparison!.groups[1]!.stages[0]!.value).toBe(4);
    expect(model.comparison!.summary).not.toMatch(/NaN/);
  });

  it('keeps real differences between very large counts', () => {
    const model = buildStageFunnelModel([{ id: 'a', label: 'A', value: 30_000_000_000 }, { id: 'b', label: 'B', value: 20_000_000_000 },
      { id: 'c', label: 'C', value: 9_999_999_999 }]);
    expect(model.stages.filter(stage => stage.lossToNext?.isBiggest).map(stage => stage.id)).toEqual(['b']);
    const over = buildStageFunnelModel([{ id: 'a', label: 'A', value: 30_000_000_000 },
      { id: 'b', label: 'B', value: 20_000_000_000, reasons: [{ id: 'r', label: 'R', value: 10_000_000_001 }] }]);
    expect(over.errorCode).toBe('validationReasonsExceedLoss');
  });

  it('treats proportional fractional groups as having the same share', () => {
    const data = [{ id: 'a', label: 'Start', value: 1.2 }, { id: 'b', label: 'End', value: 0.4 }];
    const model = buildStageFunnelModel(data, { config: { mode: 'comparison', countDecimals: 1 },
      groups: [{ id: 'g', label: 'G', values: pair(0.3, 0.1) }, { id: 'h', label: 'H', values: pair(0.9, 0.3) }] });
    expect(model.comparison!.summary).toMatch(/^Every group has the same share/);
  });

  it('keeps the whole population sentences in comparison mode when its share is unavailable', () => {
    const data = [{ id: 'a', label: 'Start', value: 0 }, { id: 'b', label: 'End', value: 40 }];
    const model = buildStageFunnelModel(data, { suppressed: true, config: { mode: 'comparison' },
      groups: [{ id: 'g', label: 'G', values: pair(50, 20) }, { id: 'h', label: 'H', values: pair(60, 30) }] });
    expect(model.summary).toMatch(/^Start: suppressed\. End: 40\. The share reaching End is not available\. Lowest/);
  });
});
