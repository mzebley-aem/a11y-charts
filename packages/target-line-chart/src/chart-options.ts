import type { EChartsCoreOption } from 'echarts/core';
import type { ResolvedA11yTargetLineChartConfig, ResolvedA11yTargetLineChartTheme } from './config.js';
import type {
  A11yTargetLineChartDatum,
  A11yTargetLineChartSemanticModel,
  A11yTargetLineChartTooltipAriaLabelBuilder,
  A11yTargetLineChartTooltipContext,
  A11yTargetLineChartTooltipHtmlBuilder,
  A11yTargetLineChartTooltipRenderer,
  A11yTargetLineChartXValue
} from './model.js';
import { BASELINE_LABEL_OFFSET, placeBaselineLabel, type LabelBox, type LabelObstacles, type LabelPoint } from './baseline-label.js';
import { copyTarget, isTargetRange } from './target.js';
import { ENGLISH_TARGET_LINE_CHART_MESSAGES, formatLineMessage } from './messages.js';
import { normalizeLineData } from './semantic-model.js';
import { renderCardHtml } from '../../chart-core/src/ui/card-content.js';

interface TooltipParameter {
  dataIndex?: number;
  seriesId?: string;
  seriesName?: string;
}

export interface A11yTargetLineChartVisibleViewport {
  left: number;
  width: number;
}

interface TooltipPositionSize {
  contentSize: [number, number];
  viewSize: [number, number];
}

export interface ChartOptionContext {
  buildTooltipAriaLabel?: A11yTargetLineChartTooltipAriaLabelBuilder;
  buildTooltipHtml?: A11yTargetLineChartTooltipHtmlBuilder;
  config: ResolvedA11yTargetLineChartConfig;
  data: A11yTargetLineChartDatum[];
  formatValue: (value: number | null, series: 'actual' | 'target', x: A11yTargetLineChartXValue) => string;
  formatXValue: (value: A11yTargetLineChartXValue) => string;
  /** Drawn size of the chart, read on every layout. Without it the baseline label keeps its default place. */
  getChartSize?: () => { height: number; width: number };
  /** Current legend selection, which can change without the options being rebuilt. */
  getLegendSelection?: () => Record<string, boolean> | undefined;
  getVisibleViewport?: () => A11yTargetLineChartVisibleViewport;
  legendSelection?: Record<string, boolean>;
  model: A11yTargetLineChartSemanticModel;
  message?: (key: string, values?: Record<string, unknown>) => string;
  reducedMotion: boolean;
  renderTooltip?: A11yTargetLineChartTooltipRenderer;
  subtitle?: string;
  theme: ResolvedA11yTargetLineChartTheme;
}

export function calculateTooltipPosition(
  point: [number, number],
  contentSize: [number, number],
  viewSize: [number, number],
  visibleViewport?: A11yTargetLineChartVisibleViewport
): [number, number] {
  const edgePadding = 8;
  const pointGap = 16;
  const visibleLeft = Math.max(0, Math.min(visibleViewport?.left ?? 0, viewSize[0]));
  const visibleWidth = Math.max(0, visibleViewport?.width ?? viewSize[0]);
  const visibleRight = Math.min(viewSize[0], visibleLeft + visibleWidth);
  const minX = visibleLeft + edgePadding;
  const maxX = Math.max(minX, visibleRight - contentSize[0] - edgePadding);

  let x = point[0] + pointGap;
  if (x + contentSize[0] > visibleRight - edgePadding) {
    x = point[0] - contentSize[0] - pointGap;
  }
  x = Math.max(minX, Math.min(x, maxX));

  const minY = edgePadding;
  const maxY = Math.max(minY, viewSize[1] - contentSize[1] - edgePadding);
  const y = Math.max(minY, Math.min(point[1] - contentSize[1] / 2, maxY));

  return [Math.round(x), Math.round(y)];
}

type LabelAlign = 'left' | 'center' | 'right';

interface PlotSeries {
  /** How each value label sits on its point. Centered when absent. */
  labelAlign?: (index: number) => LabelAlign;
  labels: string[] | undefined;
  size: number;
  values: Array<number | null>;
}

/** Range labels at either end are drawn inward, so they are not cut off at the chart edge. */
function rangeLabelAlign(index: number | undefined, count: number): LabelAlign {
  return index === 0 ? 'left' : index === count - 1 ? 'right' : 'center';
}

/** Pixel positions of everything the baseline label should stay clear of. */
function plotObstacles(
  series: PlotSeries[],
  toX: (index: number) => number,
  toY: (value: number) => number,
  fontSize: number
): LabelObstacles {
  const lines: LabelPoint[][] = [];
  const boxes: LabelBox[] = [];
  for (const { labelAlign, labels, size, values } of series) {
    let run: LabelPoint[] = [];
    values.forEach((value, index) => {
      if (value === null || !Number.isFinite(value)) { run = []; return; }
      const point = { x: toX(index), y: toY(value) };
      if (run.length === 0) lines.push(run);
      run.push(point);
      boxes.push({ left: point.x - size / 2, top: point.y - size / 2, width: size, height: size });
      const text = labels?.[index];
      if (text) {
        // Value labels sit 5px above their point; 0.6em is a close average digit width.
        const width = text.length * fontSize * 0.6;
        const align = labelAlign?.(index) ?? 'center';
        const left = point.x - (align === 'left' ? 0 : align === 'right' ? width : width / 2);
        boxes.push({ left, top: point.y - size / 2 - 5 - fontSize, width, height: fontSize });
      }
    });
  }
  return { lines, boxes };
}

type YBounds = { max: number; min: number };

function semanticYValues(model: A11yTargetLineChartSemanticModel): number[] {
  const values: number[] = [];
  for (const point of model.points) {
    if (!point.actualSuppressed && typeof point.actualValue === 'number') values.push(point.actualValue);
    const target = point.targetValue;
    if (isTargetRange(target)) values.push(target.min, target.max);
    else if (typeof target === 'number') values.push(target);
  }
  if (model.baseline && Number.isFinite(model.baseline.value)) values.push(model.baseline.value);
  return values.filter(Number.isFinite);
}

function minMax(values: number[]): { min: number; max: number } | undefined {
  if (values.length === 0) return undefined;
  let min = values[0]!;
  let max = min;
  for (let index = 1; index < values.length; index += 1) {
    min = Math.min(min, values[index]!);
    max = Math.max(max, values[index]!);
  }
  return { min, max };
}

function calculateZoomBounds(values: number[], config: ResolvedA11yTargetLineChartConfig): YBounds | undefined {
  const fullRange = config.yAxisBaseMax - config.yAxisBaseMin;
  if (!Number.isFinite(fullRange) || fullRange <= 0 || values.length === 0) return undefined;
  const extent = minMax(values);
  if (!extent) return undefined;
  let { min: valueMin, max: valueMax } = extent;
  // Never zoom a value outside the caller's domain or return clipped/invalid bounds.
  if (valueMin < config.yAxisBaseMin || valueMax > config.yAxisBaseMax) return undefined;
  if (valueMin === valueMax) {
    const halfSpan = Math.max(Math.abs(valueMin), 1) * 0.1;
    valueMin = Math.max(config.yAxisBaseMin, valueMin - halfSpan);
    valueMax = Math.min(config.yAxisBaseMax, valueMax + halfSpan);
  }
  const range = valueMax - valueMin;
  if (!Number.isFinite(range) || range <= 0) return undefined;
  const roughStep = range / 5;
  const exponent = Math.floor(Math.log10(roughStep));
  const magnitude = 10 ** exponent;
  if (!Number.isFinite(roughStep) || roughStep <= 0 || !Number.isFinite(magnitude) || magnitude <= 0) return undefined;
  const fraction = roughStep / magnitude;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  const step = niceFraction * magnitude;
  const padding = range * 0.06;
  const round = (value: number): number => Number(value.toPrecision(12));
  const min = Math.max(config.yAxisBaseMin, round(Math.floor((valueMin - padding) / step) * step));
  const max = Math.min(config.yAxisBaseMax, round(Math.ceil((valueMax + padding) / step) * step));
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return undefined;
  return { min, max };
}

/** Offer a zoom only for a real spread that would use at most half the configured domain. */
export function shouldSuggestYAxisZoom(config: ResolvedA11yTargetLineChartConfig, model: A11yTargetLineChartSemanticModel): boolean {
  const values = semanticYValues(model);
  if (values.length < 2) return false;
  const extent = minMax(values);
  if (!extent) return false;
  const { min: valueMin, max: valueMax } = extent;
  if (!Number.isFinite(valueMax - valueMin) || valueMax <= valueMin) return false;
  const bounds = calculateZoomBounds(values, config);
  const fullRange = config.yAxisBaseMax - config.yAxisBaseMin;
  return bounds !== undefined && Number.isFinite(fullRange) && (bounds.max - bounds.min) / fullRange <= 0.5;
}

function calculateYBounds(config: ResolvedA11yTargetLineChartConfig, model: A11yTargetLineChartSemanticModel): YBounds {
  const full = { min: config.yAxisBaseMin, max: config.yAxisBaseMax };
  if (!config.initialZoomY) return full;
  return calculateZoomBounds(semanticYValues(model), config) ?? full;
}

/** Legend swatches are drawn in a 30 × 14 box: a line pattern with the series marker centered on it. */
export const LEGEND_ICON_WIDTH = 30;
export const LEGEND_ICON_HEIGHT = 14;

const LEGEND_LINES: Record<'solid' | 'dashed' | 'dotted', string> = {
  solid: 'M0 6h30v2H0z',
  dashed: 'M0 6h7v2H0z M23 6h7v2H23z',
  dotted: 'M0 6h2v2H0z M4 6h2v2H4z M24 6h2v2H24z M28 6h2v2H28z'
};

const LEGEND_MARKERS: Record<'circle' | 'diamond' | 'roundRect', string> = {
  circle: 'M15 0a7 7 0 1 1 0 14a7 7 0 1 1 0-14z',
  diamond: 'M15 0L22 7L15 14L8 7z',
  roundRect: 'M10 1h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z'
};

/** Border width of a legend swatch whose series line is drawn with an outline. */
export const LEGEND_OUTLINE_WIDTH = 1.5;

/**
 * A legend entry whose swatch shows the series' line pattern, marker, and color.
 * When the series line is drawn with an outline, the swatch carries the same
 * outline, so a light series color keeps its contrast in the legend too.
 */
export function legendItem(name: string, line: 'solid' | 'dashed' | 'dotted', marker: 'circle' | 'diamond' | 'roundRect', color: string, outlineColor?: string): {
  name: string; icon: string; itemStyle: { color: string; borderColor?: string; borderWidth: number }
} {
  const itemStyle = outlineColor
    ? { color, borderColor: outlineColor, borderWidth: LEGEND_OUTLINE_WIDTH }
    : { color, borderWidth: 0 };
  return { name, icon: `path://${LEGEND_LINES[line]} ${LEGEND_MARKERS[marker]}`, itemStyle };
}

function applyOpacity(color: string, opacity: number): string {
  const longHex = /^#[0-9a-f]{6}$/i.exec(color);
  const shortHex = /^#[0-9a-f]{3}$/i.exec(color);
  if (longHex || shortHex) {
    const hex = shortHex
      ? `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`
      : color;
    return `rgba(${Number.parseInt(hex.slice(1, 3), 16)},${Number.parseInt(hex.slice(3, 5), 16)},${Number.parseInt(hex.slice(5, 7), 16)},${opacity})`;
  }
  return color.replace(/^rgb\(([^)]+)\)$/i, `rgba($1,${opacity})`);
}

function createPattern(
  type: 'diagonal' | 'dots' | 'horizontal',
  stroke: string,
  background: string,
  opacity: number
): string | { image: HTMLCanvasElement; repeat: 'repeat' } {
  if (typeof document === 'undefined') return background;
  const canvas = document.createElement('canvas');
  canvas.width = 20;
  canvas.height = 20;
  const drawing = canvas.getContext('2d');
  if (!drawing) return background;
  drawing.fillStyle = applyOpacity(background, opacity);
  drawing.fillRect(0, 0, 20, 20);
  drawing.strokeStyle = stroke;
  drawing.fillStyle = stroke;
  drawing.lineWidth = 2;
  if (type === 'diagonal') {
    drawing.beginPath(); drawing.moveTo(0, 18); drawing.lineTo(18, 0); drawing.stroke();
    drawing.beginPath(); drawing.moveTo(2, 20); drawing.lineTo(20, 2); drawing.stroke();
  } else if (type === 'horizontal') {
    drawing.beginPath(); drawing.moveTo(0, 10); drawing.lineTo(20, 10); drawing.stroke();
  } else {
    for (let y = 4; y < 20; y += 8) for (let x = 4; x < 20; x += 8) {
      drawing.beginPath(); drawing.arc(x, y, 2, 0, Math.PI * 2); drawing.fill();
    }
  }
  return { image: canvas, repeat: 'repeat' };
}

function areaColor(kind: 'actual' | 'target', config: ResolvedA11yTargetLineChartConfig, theme: ResolvedA11yTargetLineChartTheme) {
  const selected = kind === 'actual' ? config.actualPattern : config.targetPattern;
  const themed = kind === 'actual' ? theme.actualPatternType : theme.targetPatternType;
  const type = selected !== 'none' ? selected : themed;
  const fill = kind === 'actual' ? theme.actualFill : theme.targetFill;
  if (type === 'none') return fill;
  return createPattern(
    type,
    kind === 'actual' ? theme.actualPatternColor : theme.targetPatternColor,
    fill,
    kind === 'actual' ? theme.actualFillOpacity : theme.targetFillOpacity
  );
}

function tooltipContext(index: number, context: ChartOptionContext): A11yTargetLineChartTooltipContext | undefined {
  const datum = context.data[index];
  const interpretation = context.model.points[index];
  if (!datum || !interpretation) return undefined;
  const differenceLabel = interpretation.targetDifference
    ? interpretation.targetDifference.relation === 'equal'
      ? context.message?.('tooltipDifferenceEqual', { actual: context.config.actualSeriesLabel, target: context.config.targetSeriesLabel.toLocaleLowerCase() }) ?? `${context.config.actualSeriesLabel} equals ${context.config.targetSeriesLabel.toLocaleLowerCase()}`
      : context.message?.('tooltipDifference', { actual: context.config.actualSeriesLabel, description: interpretation.targetDifference.description }) ?? `${context.config.actualSeriesLabel} is ${interpretation.targetDifference.description}`
    : '';
  // The raw author datum may hold a suppressed zero; expose the model's masked actual instead.
  const copiedDatum: A11yTargetLineChartDatum = { x: datum.x instanceof Date ? new Date(datum.x.getTime()) : datum.x, actual: interpretation.actualValue, target: copyTarget(datum.target) };
  const copiedInterpretation = {
    ...interpretation,
    x: interpretation.x instanceof Date ? new Date(interpretation.x.getTime()) : interpretation.x,
    targetValue: copyTarget(interpretation.targetValue),
    targetDifference: interpretation.targetDifference ? { ...interpretation.targetDifference } : null,
    baseline: interpretation.baseline ? {
      ...interpretation.baseline,
      x: interpretation.baseline.x instanceof Date ? new Date(interpretation.baseline.x.getTime()) : interpretation.baseline.x,
      difference: interpretation.baseline.difference ? { ...interpretation.baseline.difference } : null
    } : null
  };
  return {
    datum: copiedDatum,
    index,
    interpretation: copiedInterpretation,
    xLabel: interpretation.xLabel,
    year: datum.x instanceof Date ? interpretation.xLabel : datum.x,
    actualValue: interpretation.actualValue,
    targetValue: copyTarget(interpretation.targetValue),
    actualFormatted: interpretation.actualFormatted,
    targetFormatted: interpretation.targetFormatted,
    actualLabel: interpretation.actualFormatted,
    targetLabel: interpretation.targetFormatted,
    diffPercent: interpretation.targetDifference?.absoluteValue ?? null,
    diffFormatted: interpretation.targetDifference?.formatted ?? null,
    differenceLabel,
    relation: interpretation.relation,
    relationLabel: interpretation.outcome === 'unavailable' ? '' : interpretation.outcomeLabel,
    actualSuppressed: interpretation.actualSuppressed,
    theme: { ...context.theme }
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  })[character] ?? character);
}

function defaultTooltip(ctx: A11yTargetLineChartTooltipContext, context: ChartOptionContext): string {
  const { config, theme } = context;
  const hasBoth = ctx.relation !== 'incomplete';
  const direction = ctx.relation === 'above' ? 'up' : ctx.relation === 'below' ? 'down' : 'equal';
  const trendSymbol = direction === 'up' ? theme.trendUpSymbol : direction === 'down' ? theme.trendDownSymbol : theme.trendEqualSymbol;
  const defaultAria = ctx.interpretation.narrative;
  let aria = defaultAria;
  try { aria = context.buildTooltipAriaLabel?.(ctx) || defaultAria; } catch { /* use default */ }
  const message = (key: keyof typeof ENGLISH_TARGET_LINE_CHART_MESSAGES, values: Record<string, unknown>): string =>
    context.message?.(key, values) ?? formatLineMessage(ENGLISH_TARGET_LINE_CHART_MESSAGES[key], values);
  const status = !hasBoth ? undefined : config.trendMode === 'arrows'
    ? { text: trendSymbol, className: `perf-tooltip__trend perf-tooltip__trend--${direction}`, ariaHidden: true }
    : { text: ctx.relationLabel, className: 'perf-tooltip__status', ariaHidden: true };
  return renderCardHtml({
    heading: message('tooltipHeader', { period: ctx.xLabel }),
    role: 'group', ariaLabel: aria, titleTag: 'div',
    rows: [
      { text: message('tooltipActual', { series: config.actualSeriesLabel, value: ctx.actualFormatted }) },
      { text: message('tooltipTarget', { series: config.targetSeriesLabel, value: ctx.targetFormatted }) }
    ],
    ...(ctx.differenceLabel ? { description: message('tooltipDifferenceText', { description: ctx.differenceLabel }) } : {}),
    ...(status ? { status } : {}),
    visuallyHidden: !config.showTooltipVisual
  }, {
    root: 'perf-tooltip', visuallyHidden: 'perf-tooltip--visually-hidden',
    header: 'perf-tooltip__year', heading: 'perf-tooltip__heading', title: 'perf-tooltip__title',
    status: '', values: 'perf-tooltip__values', row: 'perf-tooltip__row', description: 'perf-tooltip__diff'
  });
}

export function buildChartOptions(context: ChartOptionContext): EChartsCoreOption {
  // Suppression is decided by the semantic model; points arrive with actualValue already masked.
  const data = normalizeLineData(context.data);
  const safeContext = { ...context, data };
  const { config, formatValue, formatXValue, reducedMotion, theme } = context;
  const categories = data.map((item) => formatXValue(item.x));
  let actual = context.model.points.map((point) => point.actualValue);
  const target = data.map((item) => isTargetRange(item.target) ? item.target.min : item.target ?? null);
  const scalarTarget = data.map((item) => isTargetRange(item.target) ? null : item.target ?? null);
  const rangeUpper = data.map((item) => isTargetRange(item.target) ? item.target.max : null);
  const hasRanges = data.some((item) => isTargetRange(item.target));
  if (config.autoDetectGaps) {
    let last = -1;
    actual.forEach((value, index) => { if (value !== null) last = index; });
    actual = actual.map((value, index) => index > last && last >= 0 ? null : value);
  }
  const bounds = calculateYBounds(config, safeContext.model);
  const series: Array<Record<string, unknown>> = [];
  const grid = { left: config.showYAxisTitle ? 70 : 42, right: 16, top: 54, bottom: config.showXAxisTitle ? 120 : 90 };
  const labelFormatter = (kind: 'actual' | 'target') => (parameter: { data?: number | null; dataIndex?: number }) => {
    const item = data[parameter.dataIndex ?? -1];
    return item ? kind === 'target'
      ? safeContext.model.points[parameter.dataIndex ?? -1]?.targetFormatted ?? ''
      : formatValue(parameter.data ?? null, kind, item.x) : '';
  };

  if (context.model.baseline) {
    const baseline = context.model.baseline;
    series.push({
      id: 'baseline-main',
      name: config.baselineSeriesLabel,
      type: 'line',
      data: data.map(() => baseline.value),
      symbol: 'none',
      lineStyle: {
        color: theme.baselineColor,
        type: theme.baselineLineType,
        width: theme.baselineLineWidth
      },
      silent: true,
      tooltip: { show: false },
      z: 2
    });
    series.push({
      id: 'baseline-marker',
      name: config.baselineSeriesLabel,
      type: 'scatter',
      data: [[categories[0], baseline.value]],
      symbol: 'roundRect',
      symbolSize: theme.baselineSymbolSize,
      itemStyle: {
        color: theme.baselineColor,
        borderColor: theme.pointBorderColor,
        borderWidth: theme.pointBorderWidth
      },
      silent: true,
      tooltip: { show: false },
      z: 3
    });
    // The label is its own layer above the lines, so it stays readable when no
    // place along the baseline is clear.
    series.push({
      id: 'baseline-label',
      name: config.baselineSeriesLabel,
      type: 'scatter',
      data: [[categories[0], baseline.value]],
      symbolSize: theme.baselineSymbolSize,
      itemStyle: { opacity: 0 },
      label: {
        show: true,
        // Otherwise the label takes the hidden marker's opacity.
        opacity: 1,
        formatter: `${baseline.xLabel} ${config.baselineSeriesLabel.toLocaleLowerCase()}: ${baseline.formatted}`,
        position: 'right',
        distance: 8,
        offset: [0, BASELINE_LABEL_OFFSET],
        backgroundColor: 'rgba(255,255,255,0.92)',
        borderRadius: 3,
        padding: [2, 4],
        color: theme.baselineLabelColor,
        fontSize: theme.labelFontSize,
        fontWeight: 600
      },
      labelLayout: ({ labelRect }: { labelRect: { height: number; width: number } }) => {
        const size = context.getChartSize?.();
        if (!size) return {};
        const plot = {
          left: grid.left, top: grid.top,
          width: size.width - grid.left - grid.right, height: size.height - grid.top - grid.bottom
        };
        if (plot.width <= 0 || plot.height <= 0) return {};
        const toX = (index: number): number => plot.left + plot.width * (data.length > 1 ? index / (data.length - 1) : 0.5);
        const toY = (value: number): number => plot.top + plot.height * (bounds.max - value) / (bounds.max - bounds.min);
        const selection = context.getLegendSelection?.() ?? context.legendSelection;
        const shown: PlotSeries[] = [];
        if (selection?.[config.actualSeriesLabel] ?? config.showActualLine) shown.push({
          labels: config.showActualValues ? safeContext.model.points.map((point) => point.actualFormatted) : undefined,
          size: theme.actualSymbolSize, values: actual
        });
        if (selection?.[config.targetSeriesLabel] ?? config.showTargetLine) {
          const labels = config.showTargetValues ? safeContext.model.points.map((point) => point.targetFormatted) : undefined;
          // A range's label sits on its upper bound; a single target's on its point.
          const isRange = (index: number): boolean => isTargetRange(data[index]?.target);
          shown.push({ labels: labels?.map((text, index) => isRange(index) ? '' : text), size: theme.targetSymbolSize, values: target });
          if (hasRanges) shown.push({
            labelAlign: (index) => rangeLabelAlign(index, data.length),
            labels: labels?.map((text, index) => isRange(index) ? text : ''),
            size: theme.targetSymbolSize, values: rangeUpper
          });
        }
        const obstacles = plotObstacles(shown, toX, toY, theme.labelFontSize);
        if (hasRanges && (selection?.[config.targetSeriesLabel] ?? config.showTargetLine)) {
          // Each range also draws a whisker between its bounds.
          data.forEach((item, index) => {
            if (isTargetRange(item.target)) obstacles.lines.push([
              { x: toX(index), y: toY(item.target.min) }, { x: toX(index), y: toY(item.target.max) }
            ]);
          });
        }
        const place = placeBaselineLabel({
          plot,
          label: { width: labelRect.width, height: labelRect.height },
          y: toY(baseline.value),
          preferredLeft: toX(0) + theme.baselineSymbolSize / 2 + 8,
          obstacles
        });
        return { x: place.left, y: place.top, align: 'left', verticalAlign: 'top' };
      },
      silent: true,
      tooltip: { show: false },
      z: 7
    });
  }

  if (config.fillTarget) series.push({
    id: 'target-area', name: config.targetSeriesLabel, type: 'line', data: scalarTarget, connectNulls: false, symbol: 'none',
    lineStyle: { width: 0 }, areaStyle: { color: areaColor('target', config, theme), opacity: theme.targetFillOpacity },
    silent: true, tooltip: { show: false }, z: 0
  });
  if (hasRanges) {
    const fill = areaColor('target', config, theme);
    series.push({
      id: 'target-range', name: config.targetSeriesLabel, type: 'custom',
      data: data.map((item, index) => isTargetRange(item.target) ? [index, item.target.min, item.target.max] : [index, null, null]),
      encode: { x: 0, y: [1, 2] }, clip: true,
      renderItem: (parameters: { dataIndex: number }, api: { coord: (value: number[]) => number[] }) => {
        const index = parameters.dataIndex;
        const range = data[index]?.target;
        if (!isTargetRange(range)) return;
        const lower = api.coord([index, range.min]);
        const upper = api.coord([index, range.max]);
        const next = data[index + 1]?.target;
        const children: Array<Record<string, unknown>> = [];
        // Only adjacent range rows form a band; missing and scalar rows break it.
        if (config.fillTarget && isTargetRange(next)) {
          children.push({
            type: 'polygon', transition: ['shape'], shape: { points: [lower, api.coord([index + 1, next.min]), api.coord([index + 1, next.max]), upper] },
            style: { fill, opacity: theme.targetFillOpacity }
          });
        }
        // A whisker also exposes both bounds for isolated or single-period ranges.
        children.push({
          type: 'line', transition: ['shape'], shape: { x1: lower[0], y1: lower[1], x2: upper[0], y2: upper[1] },
          style: { stroke: theme.targetColor, lineWidth: 2, lineDash: [4, 4] }
        });
        return { type: 'group', children };
      },
      itemStyle: { color: theme.targetColor }, silent: true, tooltip: { show: false }, z: 2
    });
    if (theme.targetLineOutlineWidth > theme.lineWidth) series.push({
      id: 'target-upper-outline', name: config.targetSeriesLabel, type: 'line', data: rangeUpper, connectNulls: false, symbol: 'none',
      lineStyle: { width: theme.targetLineOutlineWidth, color: theme.targetLineOutlineColor, cap: 'round', join: 'round' },
      silent: true, tooltip: { show: false }, z: 2
    });
    series.push({
      id: 'target-upper', name: config.targetSeriesLabel, type: 'line', data: rangeUpper, connectNulls: false,
      symbol: 'diamond', symbolSize: theme.targetSymbolSize,
      lineStyle: { color: theme.targetColor, type: 'dashed', width: theme.lineWidth },
      itemStyle: { color: theme.targetColor, borderColor: theme.pointBorderColor, borderWidth: theme.pointBorderWidth },
      label: { show: config.showTargetValues, formatter: labelFormatter('target'), position: 'top', color: theme.targetLabelColor, fontSize: theme.labelFontSize },
      labelLayout: ({ dataIndex }: { dataIndex?: number }) => ({
        align: rangeLabelAlign(dataIndex, data.length), hideOverlap: true
      }), z: 4
    });
  }
  if (config.fillActual) series.push({
    id: 'actual-area', name: config.actualSeriesLabel, type: 'line', data: actual, connectNulls: false, symbol: 'none',
    lineStyle: { width: 0 }, areaStyle: { color: areaColor('actual', config, theme), opacity: theme.actualFillOpacity },
    silent: true, tooltip: { show: false }, z: 1
  });
  if (theme.targetLineOutlineWidth > theme.lineWidth) series.push({
    id: 'target-outline', name: config.targetSeriesLabel, type: 'line', data: target, symbol: 'none',
    lineStyle: { width: theme.targetLineOutlineWidth, color: theme.targetLineOutlineColor, cap: 'round', join: 'round' },
    silent: true, tooltip: { show: false }, z: 2
  });
  series.push({
    id: 'target-main', name: config.targetSeriesLabel, type: 'line', data: target, connectNulls: false, symbol: 'diamond', symbolSize: theme.targetSymbolSize,
    lineStyle: { color: theme.targetColor, type: 'dashed', width: theme.lineWidth },
    itemStyle: { color: theme.targetColor, borderColor: theme.pointBorderColor, borderWidth: theme.pointBorderWidth, shadowBlur: theme.pointShadowBlur, shadowColor: theme.pointShadowColor },
    emphasis: { scale: !reducedMotion, itemStyle: { borderColor: theme.targetEmphasisBorderColor, borderWidth: theme.emphasisBorderWidth, color: theme.targetEmphasisFillColor } },
    label: { show: config.showTargetValues, formatter: (parameter: { data?: number | null; dataIndex?: number }) => isTargetRange(data[parameter.dataIndex ?? -1]?.target) ? '' : labelFormatter('target')(parameter), position: 'top', color: theme.targetLabelColor, fontSize: theme.labelFontSize }, z: 4
  });
  if (theme.actualLineOutlineWidth > theme.lineWidth) series.push({
    id: 'actual-outline', name: config.actualSeriesLabel, type: 'line', data: actual, connectNulls: false, symbol: 'none',
    lineStyle: { width: theme.actualLineOutlineWidth, color: theme.actualLineOutlineColor, cap: 'round', join: 'round' },
    silent: true, tooltip: { show: false }, z: 3
  });
  series.push({
    id: 'actual-main', name: config.actualSeriesLabel, type: 'line', data: actual, connectNulls: false, symbol: 'circle', symbolSize: theme.actualSymbolSize,
    lineStyle: { color: theme.actualColor, type: 'solid', width: theme.lineWidth },
    itemStyle: { color: theme.actualColor, borderColor: theme.pointBorderColor, borderWidth: theme.pointBorderWidth, shadowBlur: theme.pointShadowBlur, shadowColor: theme.pointShadowColor },
    emphasis: { scale: !reducedMotion, itemStyle: { borderColor: theme.actualEmphasisBorderColor, borderWidth: theme.emphasisBorderWidth, color: theme.actualEmphasisFillColor } },
    label: { show: config.showActualValues, formatter: labelFormatter('actual'), position: 'top', color: theme.actualLabelColor, fontSize: theme.labelFontSize }, z: 6
  });

  return {
    animation: !reducedMotion,
    animationDuration: reducedMotion ? 0 : 600,
    animationDurationUpdate: reducedMotion ? 0 : 650,
    animationEasing: reducedMotion ? 'linear' : 'cubicOut',
    animationEasingUpdate: reducedMotion ? 'linear' : 'cubicInOut',
    aria: { enabled: false },
    grid,
    legend: {
      top: 4,
      // Each series is drawn as several layers (fill, outline, main line) that
      // share its name, and ECharts would otherwise copy the swatch from the
      // first of them. Draw every swatch explicitly from the series' own theme.
      itemWidth: LEGEND_ICON_WIDTH,
      itemHeight: LEGEND_ICON_HEIGHT,
      data: [
        legendItem(config.actualSeriesLabel, 'solid', 'circle', theme.actualColor,
          theme.actualLineOutlineWidth > theme.lineWidth ? theme.actualLineOutlineColor : undefined),
        legendItem(config.targetSeriesLabel, 'dashed', 'diamond', theme.targetColor,
          theme.targetLineOutlineWidth > theme.lineWidth ? theme.targetLineOutlineColor : undefined),
        ...(context.model.baseline ? [legendItem(config.baselineSeriesLabel, theme.baselineLineType, 'roundRect', theme.baselineColor)] : [])
      ],
      textStyle: { fontSize: theme.legendFontSize },
      selected: {
        [config.actualSeriesLabel]: context.legendSelection?.[config.actualSeriesLabel] ?? config.showActualLine,
        [config.targetSeriesLabel]: context.legendSelection?.[config.targetSeriesLabel] ?? config.showTargetLine,
        ...(context.model.baseline ? {
          [config.baselineSeriesLabel]: context.legendSelection?.[config.baselineSeriesLabel] ?? true
        } : {})
      }
    },
    title: context.subtitle ? { text: context.subtitle, left: 'center', top: 24, textStyle: { fontSize: 12, fontWeight: 400 } } : undefined,
    series,
    tooltip: {
      trigger: 'axis', confine: true, renderMode: 'html', appendToBody: false,
      position: (
        point: [number, number],
        _parameters: TooltipParameter | TooltipParameter[],
        _element: HTMLElement,
        _rect: unknown,
        size: TooltipPositionSize
      ) => calculateTooltipPosition(point, size.contentSize, size.viewSize, context.getVisibleViewport?.()),
      axisPointer: { type: 'line', lineStyle: { color: theme.focusLineColor, width: theme.focusLineWidth, type: theme.focusLineType } },
      backgroundColor: 'transparent', borderWidth: 0, padding: 0, extraCssText: 'box-shadow:none;padding:0;',
      formatter: (parameters: TooltipParameter | TooltipParameter[]) => {
        const list = Array.isArray(parameters) ? parameters : [parameters];
        const main = list.find((parameter) => parameter.seriesId === 'actual-main' || parameter.seriesName === config.actualSeriesLabel)
          ?? list.find((parameter) => parameter.seriesId === 'target-main' || parameter.seriesName === config.targetSeriesLabel);
        const ctx = tooltipContext(main?.dataIndex ?? -1, safeContext);
        if (!ctx) return '';
        if (context.renderTooltip) {
          try { return context.renderTooltip(ctx); } catch { /* use string renderer */ }
        }
        if (context.buildTooltipHtml) {
          try { return context.buildTooltipHtml(ctx); } catch { /* use default */ }
        }
        return defaultTooltip(ctx, context);
      }
    },
    xAxis: {
      type: 'category', boundaryGap: false, data: categories, axisLabel: { interval: 0, fontSize: theme.axisLabelFontSize },
      name: config.showXAxisTitle ? config.xAxisTitle : undefined, nameLocation: 'middle', nameGap: 50,
      nameTextStyle: { fontSize: theme.xAxisTitleFontSize, fontWeight: theme.xAxisTitleFontWeight, color: theme.xAxisTitleColor }
    },
    yAxis: {
      type: 'value', min: bounds.min, max: bounds.max,
      axisLabel: {
        fontSize: theme.axisLabelFontSize,
        formatter: (value: number) => new Intl.NumberFormat(config.locale, {
          ...(config.valuePreset === 'percent' ? { style: 'percent' as const } : {}),
          minimumFractionDigits: config.axisDecimalPlaces,
          maximumFractionDigits: config.axisDecimalPlaces
        }).format(config.valuePreset === 'percent' ? Number(value) / 100 : Number(value))
      },
      name: config.showYAxisTitle ? config.yAxisTitle : undefined, nameLocation: 'middle', nameGap: 48, nameRotate: 90,
      nameTextStyle: { fontSize: theme.yAxisTitleFontSize, fontWeight: theme.yAxisTitleFontWeight, color: theme.yAxisTitleColor }
    }
  };
}
