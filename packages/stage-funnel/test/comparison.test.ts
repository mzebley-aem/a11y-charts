import { describe, expect, it } from 'vitest';
import { buildStageFunnelCsv, buildStageFunnelModel, type A11yStageFunnelGroup } from '../src/core.js';

const stages = [
  { id: 'exiting', label: 'Exiting Part C', value: 298 },
  { id: 'referred', label: 'Referred to Part B', value: 261 },
  { id: 'eligible', label: 'Found eligible', value: 259 },
  { id: 'participant', label: 'Part B participants', value: 126 }
];
const group = (id: string, label: string, [a, b, c, d]: (number | null)[]): A11yStageFunnelGroup =>
  ({ id, label, values: { exiting: a!, referred: b!, eligible: c!, participant: d! } });
const groups = () => [
  group('dd', 'Developmental delay', [109, 99, 98, 51]),
  group('risk', 'At-risk', [102, 89, 88, 45]),
  group('dx', 'Diagnosed condition', [87, 73, 73, 30])
];
const options = (extra = {}) => ({
  groups: groups(), allLabel: 'All children', unitLabel: { one: 'child', other: 'children' },
  config: { mode: 'comparison' as const }, ...extra
});

describe('comparison mode', () => {
  it('names the lowest and highest groups with both numbers and the share for everyone', () => {
    const model = buildStageFunnelModel(stages, options());
    expect(model.error).toBeNull();
    expect(model.summary).toBe(
      'Part B participants: 126 children, 42% of the 298 at the start. ' +
      'Lowest share reaching Part B participants: Diagnosed condition, 30 of 87 children (34%). ' +
      'All children: 42%. ' +
      'Highest: Developmental delay, 51 of 109 children (47%).'
    );
  });

  it('gives every group its own shares of its own start, with All first', () => {
    const comparison = buildStageFunnelModel(stages, options()).comparison!;
    expect(comparison.groups.map(row => row.label)).toEqual(['All children', 'Developmental delay', 'At-risk', 'Diagnosed condition']);
    expect(comparison.groups[3]!.stages[3]!.sentence).toBe('Part B participants: 30 children, 34% of the 87 at the start.');
    expect(comparison.groups[3]!.sentence).toBe('Diagnosed condition: 30 of 87 children reached Part B participants (34%).');
  });

  it('marks small groups and leaves them out of highest and lowest, saying so', () => {
    const model = buildStageFunnelModel(stages, options({
      groups: [...groups(), group('tiny', 'Tiny group', [12, 9, 9, 1])], config: { mode: 'comparison', minimumGroupSize: 30 }
    }));
    expect(model.comparison!.groups.find(row => row.id === 'tiny')!.isSmall).toBe(true);
    expect(model.summary).toContain('Lowest share reaching Part B participants: Diagnosed condition');
    expect(model.summary).toContain('Small groups, under 30 at the start, are left out: Tiny group.');
  });

  it('leaves groups with suppressed values out of the ranking and never shows their share', () => {
    const model = buildStageFunnelModel(stages, options({
      suppressed: true, groups: [...groups(), group('hidden', 'Hidden group', [40, 35, 35, 0])]
    }));
    const hidden = model.comparison!.groups.find(row => row.id === 'hidden')!;
    expect(hidden.overall).toBeNull();
    expect(hidden.overallText).toBe('Suppressed');
    expect(hidden.stages[2]!.lossToNext!.status).toBe('suppressed');
    expect(model.summary).toContain('Groups with suppressed or unreported values are left out: Hidden group.');
    expect(hidden.stages[3]!.value).toBeNull();
    expect(hidden.stages[3]!.shareOfStart).toBeNull();
    expect(hidden.stages[2]!.lossToNext!.count).toBeNull();
    expect(buildStageFunnelCsv(model).split('\r\n').pop()).toBe('Hidden group,40,100%,35,88%,35,88%,Suppressed,Suppressed,');
  });

  it('says when every group reached the end at the same share', () => {
    const model = buildStageFunnelModel(stages, options({ groups: [group('a', 'A', [10, 9, 8, 5]), group('b', 'B', [20, 18, 16, 10])] }));
    expect(model.summary).toContain('Every group has the same share reaching Part B participants: 50%.');
  });

  it('says when there are too few groups to compare', () => {
    expect(buildStageFunnelModel(stages, options({ groups: [groups()[0]!] })).summary).toContain('There are not enough groups to compare.');
  });

  it.each([
    ['no groups', undefined, 'comparisonRequiresGroups'],
    ['an empty list', [], 'comparisonRequiresGroups'],
    ['a missing stage', [{ id: 'g', label: 'G', values: { exiting: 1, referred: 1, eligible: 1 } }], 'validationInvalidGroups'],
    ['an unknown stage', [{ id: 'g', label: 'G', values: { exiting: 1, referred: 1, eligible: 1, participant: 1, extra: 1 } }], 'validationInvalidGroups'],
    ['a growing stage', [group('g', 'G', [5, 6, 4, 1])], 'validationGroupStageIncrease']
  ])('rejects %s', (_name, input, code) => {
    expect(buildStageFunnelModel(stages, { groups: input as never, config: { mode: 'comparison' } }).errorCode).toBe(code);
  });

  it('exports one row per group with counts and shares for each stage', () => {
    const csv = buildStageFunnelCsv(buildStageFunnelModel(stages, options({ config: { mode: 'comparison', minimumGroupSize: 90 } })));
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('Group,Exiting Part C: count,Exiting Part C: percent of the group at the start,' +
      'Referred to Part B: count,Referred to Part B: percent of the group at the start,' +
      'Found eligible: count,Found eligible: percent of the group at the start,' +
      'Part B participants: count,Part B participants: percent of the group at the start,Note');
    expect(lines[1]).toBe('All children,298,100%,261,88%,259,87%,126,42%,');
    expect(lines[4]).toBe('Diagnosed condition,87,100%,73,84%,73,84%,30,34%,Small group');
  });
});
