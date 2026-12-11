import { describe, expect, it } from 'vitest';
import { buildBarModel } from '../src/semantic-model.js';
import { resolveConfig } from '../src/config.js';

const stages = [
  { id: 'exiting', label: 'Exiting Part C', value: 298 },
  { id: 'referred', label: 'Referred to Part B', value: 261 },
  { id: 'eligible', label: 'Eligible for Part B', value: 259 },
  { id: 'participant', label: 'Part B participants', value: 126 }
];

describe('summaryStyle', () => {
  it('defaults to naming the largest category', () => {
    expect(resolveConfig({}).summaryStyle).toBe('largest');
    expect(resolveConfig({ summaryStyle: 'bogus' as never }).summaryStyle).toBe('largest');
    expect(buildBarModel(stages).summary).toContain('Exiting Part C has the largest reported value');
  });

  it('describes ordered categories by their endpoints and largest step', () => {
    const { summary } = buildBarModel(stages, { config: { summaryStyle: 'sequence', showPercentages: false } });
    expect(summary).toBe(
      'From Exiting Part C to Part B participants, the value goes from 298 to 126. ' +
      'The largest change is a decrease of 133 from Eligible for Part B (259) to Part B participants (126).'
    );
  });

  it('reports increases and unchanged sequences', () => {
    const rising = buildBarModel([
      { id: 'a', label: '2022', value: 10 }, { id: 'b', label: '2023', value: 40 }, { id: 'c', label: '2024', value: 45 }
    ], { config: { summaryStyle: 'sequence' } });
    expect(rising.summary).toContain('an increase of 30 from 2022 (10) to 2023 (40)');
    const flat = buildBarModel([
      { id: 'a', label: 'A', value: 5 }, { id: 'b', label: 'B', value: 5 }
    ], { config: { summaryStyle: 'sequence' } });
    expect(flat.summary).toBe('From A to B, the value goes from 5 to 5. The value is the same in every category.');
  });

  it('keeps the cautious summary when values are missing or suppressed', () => {
    const missing = buildBarModel([{ id: 'a', label: 'A', value: 5 }, { id: 'b', label: 'B', value: null }],
      { config: { summaryStyle: 'sequence' } });
    expect(missing.summary).toContain('Some category values may be unavailable');
    const suppressed = buildBarModel([{ id: 'a', label: 'A', value: 5 }, { id: 'b', label: 'B', value: 0 }],
      { suppressed: true, config: { summaryStyle: 'sequence' } });
    expect(suppressed.summary).toContain('Some category values may be unavailable');
  });

  it('uses localized number formatting and translated messages', () => {
    const { summary } = buildBarModel([
      { id: 'a', label: 'A', value: 12000 }, { id: 'b', label: 'B', value: 2000 }
    ], {
      config: { summaryStyle: 'sequence', locale: 'de-DE' },
      messages: { summarySequenceDecrease: 'Größter Rückgang: {difference} ({fromLabel} → {toLabel}).' }
    });
    expect(summary).toContain('Größter Rückgang: 10.000 (A → B).');
  });
});
