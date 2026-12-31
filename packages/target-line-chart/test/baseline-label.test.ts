import { describe, expect, it } from 'vitest';
import { labelCollision, placeBaselineLabel, type LabelObstacles } from '../src/baseline-label.js';
import { buildChartOptions } from '../src/chart-options.js';
import { resolveConfig, resolveTheme } from '../src/config.js';
import type { A11yTargetLineChartConfig, A11yTargetLineChartDatum, A11yTargetLineChartTheme } from '../src/model.js';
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
    // A label too tall for either side still stays inside when it fits.
    expect(placeBaselineLabel({ plot, label: { width: 120, height: 40 }, y: 248, preferredLeft: 54, obstacles: clear }).top).toBe(210);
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
    live: { selection?: Record<string, boolean>; size?: { height: number; width: number } } = { size: { height: 400, width: 700 } },
    theme: A11yTargetLineChartTheme = {}
  ) => {
    const resolved = resolveConfig(config);
    const shared = { config: resolved, data: chartData, formatValue: (value: number | null) => `${value}%`, formatXValue: String };
    const options = buildChartOptions({
      ...shared,
      ...(live.size ? { getChartSize: () => live.size! } : {}),
      getLegendSelection: () => live.selection,
      model: buildSemanticModel({ ...shared, baseline: { x: 2020, value: 50 }, formatDifference: ({ value }) => `${value}%` }),
      reducedMotion: true,
      theme: resolveTheme(theme)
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

  it('avoids the whisker of a single range that crosses the baseline', () => {
    // A lone range draws no line or nearby point, only a whisker from 10 to 90
    // through the label's usual place beside the marker.
    const whisker = [
      { x: 2020, actual: null, target: null },
      { x: 2021, actual: null, target: { min: 10, max: 90 } },
      { x: 2022, actual: null, target: null },
      { x: 2023, actual: null, target: null }
    ];
    const plotWidth = 400 - 42 - 16;
    const whiskerX = 42 + plotWidth / 3;
    const { x } = layout(whisker, { showTargetValues: false }, { size: { height: 400, width: 400 } });
    expect(x).toBeGreaterThan(whiskerX);
  });

  it('avoids single-target value labels when other years have ranges', () => {
    // At this width the 2021 value label sits where the label would go above the line.
    const mixed = [
      { x: 2020, actual: null, target: { min: 20, max: 30 } },
      { x: 2021, actual: null, target: 47 },
      { x: 2022, actual: null, target: { min: 20, max: 30 } }
    ];
    const at = (showTargetValues: boolean) => layout(mixed, { showTargetValues }, { size: { height: 400, width: 330 } });
    expect(at(true)).not.toEqual(at(false));
  });

  it('avoids the first range label, which is drawn rightward from its point', () => {
    // A wide marker starts the baseline label past where a centered range label
    // would end, but inside the left-aligned one.
    const first = [
      { x: 2020, actual: null, target: { min: 20, max: 40 } },
      { x: 2021, actual: null, target: null },
      { x: 2022, actual: null, target: null }
    ];
    const at = (showTargetValues: boolean) =>
      layout(first, { showTargetValues }, { size: { height: 400, width: 700 } }, { baselineSymbolSize: 60 });
    expect(at(false).y).toBeGreaterThan(baselineY);
    expect(at(true).y).toBeLessThan(baselineY);
  });

  it('avoids the last range label, which is drawn leftward from its point', () => {
    // The baseline label ends short of where a centered range label would start,
    // but inside the right-aligned one.
    const last = [
      { x: 2020, actual: null, target: null },
      { x: 2021, actual: null, target: null },
      { x: 2022, actual: null, target: { min: 20, max: 40 } }
    ];
    const at = (showTargetValues: boolean) => layout(last, { showTargetValues }, { size: { height: 400, width: 240 } });
    expect(at(false).y).toBeGreaterThan(baselineY);
    expect(at(true).y).toBeLessThan(baselineY);
  });

  it('keeps its default place when the chart size is unknown', () => {
    expect(layout(falling, {}, {})).toEqual({});
  });
});
