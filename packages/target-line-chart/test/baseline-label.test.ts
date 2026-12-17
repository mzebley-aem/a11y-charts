import { describe, expect, it } from 'vitest';
import { labelCollision, placeBaselineLabel, type LabelObstacles } from '../src/baseline-label.js';
import { buildChartOptions } from '../src/chart-options.js';
import { resolveConfig, resolveTheme } from '../src/config.js';
import type { A11yTargetLineChartConfig, A11yTargetLineChartDatum } from '../src/model.js';
import { buildSemanticModel } from '../src/semantic-model.js';

const plot = { left: 40, top: 50, width: 600, height: 200 };
const label = { width: 120, height: 18 };
const clear: LabelObstacles = { lines: [], boxes: [] };
const place = (obstacles: LabelObstacles, y = 150) =>
  placeBaselineLabel({ plot, label, y, preferredLeft: 54, obstacles });

describe('placeBaselineLabel', () => {
  it('stays just below the line beside its marker when that is clear', () => {
    expect(place(clear)).toEqual({ left: 54, top: 155 });
  });

  it('moves above the line when a series runs below it', () => {
    expect(place({ lines: [[{ x: 40, y: 165 }, { x: 640, y: 165 }]], boxes: [] })).toEqual({ left: 54, top: 127 });
  });

  it('moves to the right end when the left end is crossed above and below', () => {
    expect(place({ lines: [[{ x: 100, y: 60 }, { x: 100, y: 240 }]], boxes: [] })).toEqual({ left: 520, top: 155 });
  });

  it('finds a gap along the line when both ends are crossed', () => {
    const obstacles = { lines: [100, 580].map((x) => [{ x, y: 60 }, { x, y: 240 }]), boxes: [] };
    const { left, top } = place(obstacles);
    expect(left).toBeGreaterThan(100);
    expect(left + label.width).toBeLessThan(580);
    expect(labelCollision({ left, top, ...label }, obstacles)).toBe(0);
  });

  it('avoids points as well as lines', () => {
    expect(place({ lines: [], boxes: [{ left: 100, top: 160, width: 12, height: 12 }] })).toEqual({ left: 54, top: 127 });
  });

  it('covers as little as possible when nothing is clear', () => {
    const everywhere = [156, 164, 172].map((y) => [{ x: 40, y }, { x: 640, y }]);
    expect(place({ lines: [...everywhere, [{ x: 40, y: 136 }, { x: 640, y: 136 }]], boxes: [] }).top).toBe(127);
  });

  it('stays inside the plot', () => {
    expect(place(clear, 248).top).toBe(225);
    expect(place(clear, 52).top).toBe(57);
    expect(placeBaselineLabel({ plot: { ...plot, width: 125 }, label, y: 150, preferredLeft: 54, obstacles: clear }).left).toBe(45);
  });
});

type Layout = (parameters: { labelRect: { height: number; width: number } }) => { x?: number; y?: number };

describe('baseline label layout', () => {
  const falling: A11yTargetLineChartDatum[] = [
    { x: 2020, actual: 50, target: 90 },
    { x: 2021, actual: 10, target: 90 },
    { x: 2022, actual: 10, target: 90 }
  ];
  const layout = (
    chartData: A11yTargetLineChartDatum[],
    config: A11yTargetLineChartConfig = {},
    live: { selection?: Record<string, boolean>; size?: { height: number; width: number } } = { size: { height: 400, width: 700 } }
  ) => {
    const resolved = resolveConfig(config);
    const shared = { config: resolved, data: chartData, formatValue: (value: number | null) => `${value}%`, formatXValue: String };
    const options = buildChartOptions({
      ...shared,
      ...(live.size ? { getChartSize: () => live.size! } : {}),
      getLegendSelection: () => live.selection,
      model: buildSemanticModel({ ...shared, baseline: { x: 2020, value: 50 }, formatDifference: ({ value }) => `${value}%` }),
      reducedMotion: true,
      theme: resolveTheme({})
    });
    const series = (options['series'] as Array<Record<string, unknown>>).find((item) => item['id'] === 'baseline-label')!;
    return (series['labelLayout'] as Layout)({ labelRect: label });
  };
  const baselineY = 54 + (400 - 54 - 90) / 2;

  it('moves off a falling series and returns when that series is hidden', () => {
    const live: { selection?: Record<string, boolean>; size: { height: number; width: number } } = { size: { height: 400, width: 700 } };
    expect(layout(falling, {}, live).y).toBeLessThan(baselineY);
    live.selection = { Actual: false, Target: true, Baseline: true };
    expect(layout(falling, {}, live).y).toBeGreaterThan(baselineY);
  });

  it('avoids both bounds of a target range', () => {
    const ranged = falling.map(({ x }) => ({ x, actual: null, target: { min: 20, max: 45 } }));
    expect(layout(ranged).y).toBeLessThan(baselineY);
  });

  it('keeps its default place when the chart size is unknown', () => {
    expect(layout(falling, {}, {})).toEqual({});
  });
});
