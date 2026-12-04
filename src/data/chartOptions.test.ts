import { describe, expect, it } from 'vitest';
import { buildSnapshot } from './mock/snapshot';
import { selectEnergy, selectProduction } from './selectors';
import {
  energyTrendOption,
  planOption,
  productionTrendOption,
  yieldTrendOption,
} from '../components/charts/chartOptions';

const fixedNow = new Date('2026-12-04T06:20:00Z');
const snapshot = buildSnapshot('day', 0, fixedNow);

interface AxisShape {
  min?: number;
  max?: number;
  interval?: number;
}

interface SeriesShape {
  name?: string;
  markLine?: { data?: Array<{ yAxis?: number }>; label?: { fontSize?: number } };
  data?: unknown[];
}

interface OptionShape {
  yAxis?: AxisShape | AxisShape[];
  series?: SeriesShape[];
}

function asOption(value: unknown): OptionShape {
  return value as OptionShape;
}

function collectFontSizes(value: unknown, result: number[] = []): number[] {
  if (Array.isArray(value)) {
    for (const item of value) collectFontSizes(item, result);
    return result;
  }
  if (!value || typeof value !== 'object') return result;
  for (const [key, child] of Object.entries(value)) {
    if (key === 'fontSize' && typeof child === 'number') result.push(child);
    collectFontSizes(child, result);
  }
  return result;
}

function markLineTarget(series: SeriesShape | undefined): number | undefined {
  return series?.markLine?.data?.[0]?.yAxis;
}

describe('图表目标线不会被 Y 轴裁剪（R-02）', () => {
  it('能源综合能耗：Y 轴显式包含目标 135，本期/环比/同比三条序列齐全', () => {
    const energy = selectEnergy(snapshot);
    const current = energy.trend.find((series) => series.id === 'energy-current-overall');
    const previous = energy.trend.find((series) => series.id === 'energy-previous-overall');
    const yoy = energy.trend.find((series) => series.id === 'energy-yoy-overall');
    const option = asOption(energyTrendOption(current, previous, yoy, 135, '#22D3EE', 'day', false));
    const yAxis = option.yAxis as AxisShape;
    expect(yAxis.min).toBeLessThan(135);
    expect(yAxis.max).toBeGreaterThan(135);
    expect(option.series).toHaveLength(3);
    expect(markLineTarget(option.series?.[0])).toBe(135);
  });

  it('收率趋势：Y 轴显式包含目标 65', () => {
    const production = selectProduction(snapshot);
    const current = production.yieldTrend.find((series) => series.id === 'yield-current');
    const previous = production.yieldTrend.find((series) => series.id === 'yield-previous');
    const option = asOption(yieldTrendOption(current, previous, 'day', false));
    const yAxis = option.yAxis as AxisShape;
    const target = current?.target ?? 65;
    expect(yAxis.min).toBeLessThan(target);
    expect(yAxis.max).toBeGreaterThan(target);
    expect(markLineTarget(option.series?.[0])).toBe(target);
  });

  it('生产“产量与计划”与计划明细图都有独立的目标 100% 线', () => {
    const production = selectProduction(snapshot);
    const trend = snapshot.productionTrend;
    const trendOption = asOption(
      productionTrendOption(
        trend.find((series) => series.id === 'prod-actual'),
        trend.find((series) => series.id === 'prod-plan'),
        'day',
        false,
      ),
    );
    expect((trendOption.yAxis as AxisShape[])[1]?.max).toBe(120);
    const completion = trendOption.series?.find((series) => series.name === '完成率');
    expect(markLineTarget(completion)).toBe(100);

    const planChart = asOption(planOption(production.plan, false));
    const planCompletion = planChart.series?.find((series) => series.name === '完成率');
    expect(markLineTarget(planCompletion)).toBe(100);
  });

  it('所有图表显式字号不低于 12px', () => {
    const energy = selectEnergy(snapshot);
    const production = selectProduction(snapshot);
    const options = [
      energyTrendOption(
        energy.trend.find((series) => series.id === 'energy-current-overall'),
        energy.trend.find((series) => series.id === 'energy-previous-overall'),
        energy.trend.find((series) => series.id === 'energy-yoy-overall'),
        135,
        '#22D3EE',
        'day',
        false,
      ),
      yieldTrendOption(
        production.yieldTrend.find((series) => series.id === 'yield-current'),
        production.yieldTrend.find((series) => series.id === 'yield-previous'),
        'day',
        false,
      ),
      productionTrendOption(
        snapshot.productionTrend.find((series) => series.id === 'prod-actual'),
        snapshot.productionTrend.find((series) => series.id === 'prod-plan'),
        'day',
        false,
      ),
      planOption(production.plan, false),
    ];
    for (const option of options) {
      const sizes = collectFontSizes(option);
      expect(sizes.length).toBeGreaterThan(0);
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
    }
  });
});
