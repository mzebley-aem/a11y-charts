import { CustomChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent
} from 'echarts/components';
import {
  init,
  use,
  type EChartsCoreOption,
  type EChartsType
} from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { LabelLayout } from 'echarts/features';

use([CustomChart, LineChart, ScatterChart, GridComponent, LegendComponent, TitleComponent, TooltipComponent, CanvasRenderer, LabelLayout]);

export class EchartsAdapter {
  #chart: EChartsType;
  #hasOptions = false;

  constructor(container: HTMLElement) {
    this.#chart = init(container, undefined, { renderer: 'canvas' });
  }

  dispose(): void {
    this.#chart.dispose();
  }

  resize(): void {
    this.#chart.resize();
  }

  size(): { height: number; width: number } {
    return { height: this.#chart.getHeight(), width: this.#chart.getWidth() };
  }

  /** The legend's live state, which is already current while the chart lays out. */
  legendSelection(): Record<string, boolean> | undefined {
    const options = this.#chart.getOption() as { legend?: Array<{ selected?: Record<string, boolean> }> } | undefined;
    return options?.legend?.[0]?.selected;
  }

  convertXToPixel(value: string): number | undefined {
    const pixel = this.#chart.convertToPixel({ xAxisIndex: 0 }, value);
    return typeof pixel === 'number' && Number.isFinite(pixel) ? pixel : undefined;
  }

  hideTip(): void {
    this.#chart.dispatchAction({ type: 'hideTip' });
  }

  onLegendSelection(listener: (selected: Record<string, boolean>, name?: string) => void): () => void {
    const handler = (...args: unknown[]): void => {
      const event = args[0] as { name?: string; selected?: Record<string, boolean> } | undefined;
      if (event?.selected) listener(event.selected, event.name);
    };
    this.#chart.on('legendselectchanged', handler);
    return () => this.#chart.off('legendselectchanged', handler);
  }

  showTip(dataIndex: number, preferredSeriesId: 'actual-main' | 'target-main'): void {
    const options = this.#chart.getOption() as { series?: Array<{ id?: string }> };
    const seriesIndex = options.series?.findIndex((series) => series.id === preferredSeriesId) ?? -1;
    this.#chart.dispatchAction({ type: 'showTip', dataIndex, seriesIndex: Math.max(0, seriesIndex) });
  }

  update(options: EChartsCoreOption): void {
    this.#chart.setOption(
      options,
      this.#hasOptions
        ? { notMerge: false, replaceMerge: ['series'] }
        : { notMerge: true }
    );
    this.#hasOptions = true;
  }
}
