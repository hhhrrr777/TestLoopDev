import { describe, expect, it } from 'vitest';
import { MockDashboardAdapter } from './MockDashboardAdapter';
import { isAbortError } from '../errors';
import type { Kpi, QueryContext } from '../types';

const fixedNow = new Date('2026-12-04T06:20:00Z'); // 14:20 Asia/Shanghai

function makeAdapter() {
  return new MockDashboardAdapter({ now: () => new Date(fixedNow), delayMs: 0 });
}

function context(cycleId = 0): QueryContext {
  return { range: 'day', cycleId };
}

function kpiValue(kpis: Kpi[], id: string): number | null {
  return kpis.find((kpi) => kpi.id === id)?.value ?? null;
}

describe('MockDashboardAdapter 数据覆盖', () => {
  it('生产：3 车间、6 装置、4 个最终产品计划、10 个批次', async () => {
    const adapter = makeAdapter();
    const production = await adapter.getProduction(context());
    expect(production.units).toHaveLength(6);
    expect(production.plan).toHaveLength(4);
    expect(production.batches.length).toBeGreaterThanOrEqual(8);
    expect(new Set(production.batches.map((batch) => batch.status))).toEqual(
      new Set(['delayed', 'running', 'completed']),
    );
    expect(new Set(production.filters.workshops.map((workshop) => workshop.name))).toEqual(
      new Set(['炼油车间', '化工车间', '动力车间']),
    );
  });

  it('安全：≥12 条活动告警（四级齐全）、8 类作业票、5 个重大危险源、4 类排放', async () => {
    const adapter = makeAdapter();
    const safety = await adapter.getSafety(context());
    expect(safety.alarms.items.length).toBeGreaterThanOrEqual(12);
    expect(new Set(safety.alarms.items.map((alarm) => alarm.level))).toEqual(
      new Set(['critical', 'major', 'minor', 'info']),
    );
    expect(safety.alarms.items.every((alarm) => alarm.status === 'active')).toBe(true);
    expect(safety.permits).toHaveLength(8);
    expect(new Set(safety.permits.map((permit) => permit.type)).size).toBe(8);
    expect(safety.permits.some((permit) => permit.expiresInMinutes <= 0)).toBe(true);
    expect(safety.permits.some((permit) => permit.expiresInMinutes > 0 && permit.expiresInMinutes <= 120)).toBe(true);
    expect(safety.majorHazards).toHaveLength(5);
    expect(safety.majorHazards.some((hazard) => hazard.status === 'warning')).toBe(true);
    expect(safety.emissions.map((emission) => emission.pollutant)).toEqual(['COD', 'ammonia', 'SO2', 'NOx']);
  });

  it('环保：月范围至少 1 次超标，日范围可为 0', async () => {
    const adapter = makeAdapter();
    const month = await adapter.getSafety({ range: 'month', cycleId: 0 });
    expect(month.emissions.some((emission) => emission.status === 'danger')).toBe(true);
    expect(month.exceedSummary.wasteGas).toBeGreaterThanOrEqual(1);
    const day = await adapter.getSafety(context());
    expect(day.exceedSummary.wastewater).toBe(0);
  });

  it('能源：4 类介质、3 个车间、构成占比合计约 100%', async () => {
    const adapter = makeAdapter();
    const energy = await adapter.getEnergy(context());
    expect(energy.media.map((medium) => medium.medium)).toEqual(['water', 'electricity', 'steam', 'gas']);
    expect(energy.workshops).toHaveLength(3);
    const shareTotal = energy.structure.reduce((total, item) => total + item.share, 0);
    expect(shareTotal).toBeGreaterThan(99.8);
    expect(shareTotal).toBeLessThan(100.2);
    expect(energy.kpis).toHaveLength(5);
  });
});

describe('MockDashboardAdapter 跨页一致', () => {
  it('同一 range/cycle 下总览与专业页同名指标一致', async () => {
    const adapter = makeAdapter();
    const [overview, production, safety, energy] = await Promise.all([
      adapter.getOverview(context()),
      adapter.getProduction(context()),
      adapter.getSafety(context()),
      adapter.getEnergy(context()),
    ]);
    expect(kpiValue(overview.kpis, 'overview-output')).toBe(kpiValue(production.kpis, 'production-output'));
    expect(kpiValue(overview.kpis, 'overview-capacity')).toBe(kpiValue(production.kpis, 'production-capacity'));
    expect(kpiValue(overview.kpis, 'overview-completion')).toBe(kpiValue(production.kpis, 'production-completion'));
    expect(kpiValue(overview.kpis, 'overview-load')).toBe(kpiValue(production.kpis, 'production-load'));
    expect(kpiValue(overview.kpis, 'overview-yield')).toBe(kpiValue(production.kpis, 'production-yield'));
    expect(kpiValue(overview.kpis, 'overview-alarms')).toBe(safety.alarms.total);
    expect(kpiValue(overview.kpis, 'overview-alarms')).toBe(kpiValue(safety.kpis, 'safety-alarms'));
    expect(kpiValue(overview.kpis, 'overview-hazards')).toBe(kpiValue(safety.kpis, 'safety-hazards'));
    expect(kpiValue(overview.kpis, 'overview-energy')).toBe(kpiValue(energy.kpis, 'energy-intensity'));
    expect(overview.meta.generatedAt).toBe(production.meta.generatedAt);
    expect(production.meta.generatedAt).toBe(safety.meta.generatedAt);
    expect(safety.meta.generatedAt).toBe(energy.meta.generatedAt);
  });

  it('相同 cycle 返回相同快照时间与数值', async () => {
    const adapter = makeAdapter();
    const first = await adapter.getOverview(context());
    const second = await adapter.getOverview(context());
    expect(second.meta.generatedAt).toBe(first.meta.generatedAt);
    expect(second.kpis.map((kpi) => kpi.value)).toEqual(first.kpis.map((kpi) => kpi.value));
  });
});

describe('MockDashboardAdapter 对比值覆盖', () => {
  it('页面 KPI 同比/环比覆盖正、负、持平', async () => {
    const adapter = makeAdapter();
    const overview = await adapter.getOverview(context());
    const production = await adapter.getProduction(context());
    const safety = await adapter.getSafety(context());
    const energy = await adapter.getEnergy(context());
    const values = [overview, production, safety, energy].flatMap((payload) =>
      payload.kpis.flatMap((kpi) => [kpi.comparison.yoy.value, kpi.comparison.mom.value]),
    );
    const numbers = values.filter((value): value is number => value !== null);
    expect(numbers.some((value) => value > 0)).toBe(true);
    expect(numbers.some((value) => value < 0)).toBe(true);
    expect(numbers.some((value) => value === 0)).toBe(true);
  });
});

describe('MockDashboardAdapter 刷新与故障注入', () => {
  it('刷新周期变化后至少 3 个指标变化，且幅度在合理范围', async () => {
    const adapter = makeAdapter();
    const first = await adapter.getOverview({ range: 'day', cycleId: 0 });
    const second = await adapter.getOverview({ range: 'day', cycleId: 1 });
    expect(second.meta.generatedAt).not.toBe(first.meta.generatedAt);
    const changed = first.kpis.filter((kpi, index) => kpi.value !== second.kpis[index]?.value).length;
    expect(changed).toBeGreaterThanOrEqual(3);
    for (let index = 0; index < first.kpis.length; index += 1) {
      const a = first.kpis[index].value;
      const b = second.kpis[index].value;
      if (a !== null && b !== null && a !== 0) {
        expect(Math.abs((b - a) / a)).toBeLessThan(0.06);
      }
    }
  });

  it('?mock=error：请求 reject 且错误类型可读', async () => {
    const adapter = new MockDashboardAdapter({ now: () => new Date(fixedNow), delayMs: 0, fault: 'error' });
    await expect(adapter.getOverview(context())).rejects.toMatchObject({ code: 'MOCK_ERROR' });
  });

  it('?mock=empty：返回空 KPI、空趋势和空告警，且 meta.empty=true', async () => {
    const adapter = new MockDashboardAdapter({ now: () => new Date(fixedNow), delayMs: 0, fault: 'empty' });
    const overview = await adapter.getOverview(context());
    expect(overview.meta.empty).toBe(true);
    expect(overview.kpis.every((kpi) => kpi.value === null && kpi.status === 'empty')).toBe(true);
    expect(overview.trends).toHaveLength(0);
    expect(overview.alarms.total).toBe(0);
    const safety = await adapter.getSafety(context());
    expect(safety.majorHazards).toHaveLength(0);
    expect(safety.emissions).toHaveLength(0);
  });

  it('?mock=refresh-error：首次加载成功，cycleId>0 的刷新失败', async () => {
    const adapter = new MockDashboardAdapter({ now: () => new Date(fixedNow), delayMs: 0, fault: 'refresh-error' });
    const first = await adapter.getOverview({ range: 'day', cycleId: 0 });
    expect(first.kpis.length).toBe(8);
    await expect(adapter.getOverview({ range: 'day', cycleId: 1 })).rejects.toMatchObject({ code: 'MOCK_ERROR' });
  });

  it('AbortSignal 取消请求时抛 AbortError，不产生未处理异常', async () => {
    const adapter = makeAdapter();
    const controller = new AbortController();
    controller.abort();
    try {
      await adapter.getOverview({ range: 'day', cycleId: 0, signal: controller.signal });
      throw new Error('应当被取消');
    } catch (error) {
      expect(isAbortError(error)).toBe(true);
    }
  });

  it('告警详情包含持续时间、建议与来源字段', async () => {
    const adapter = makeAdapter();
    const overview = await adapter.getOverview(context());
    const alarm = overview.alarms.items[0];
    const detail = await adapter.getAlarmDetail(alarm.id);
    expect(detail.alarm.id).toBe(alarm.id);
    expect(detail.alarm.durationMinutes).toBeGreaterThanOrEqual(0);
    expect(detail.alarm.handlingSuggestion).toBeTruthy();
    expect(detail.alarm.source).toBeTruthy();
    await expect(adapter.getAlarmDetail('ALM-NOT-FOUND')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('能源 KPI / 趋势 / 明细比较基准一致（R-01）', () => {
  const ranges = ['shift', 'day', 'month'] as const;
  const labels = ['overall', 'water', 'electricity', 'steam', 'gas'] as const;

  function lastValue(series: { points: Array<{ value: number | null }> } | undefined): number | null {
    return series?.points[series.points.length - 1]?.value ?? null;
  }

  it.each(ranges)('%s：整体与 4 类介质的环比/同比均可由趋势末点复算', async (range) => {
    const adapter = makeAdapter();
    const energy = await adapter.getEnergy({ range, cycleId: 0 });
    for (const key of labels) {
      const kpi = energy.kpis.find((item) => item.id === (key === 'overall' ? 'energy-intensity' : `energy-${key}`));
      expect(kpi, `${range}/${key} KPI 缺失`).toBeTruthy();
      if (!kpi) continue;
      const currentValue = kpi.value;
      expect(currentValue).not.toBeNull();
      const current = energy.trend.find((series) => series.id === `energy-current-${key}`);
      const previous = energy.trend.find((series) => series.id === `energy-previous-${key}`);
      const yoy = energy.trend.find((series) => series.id === `energy-yoy-${key}`);
      expect(current, `${range}/${key} 本期趋势缺失`).toBeTruthy();
      expect(previous, `${range}/${key} 环比基准趋势缺失`).toBeTruthy();
      expect(yoy, `${range}/${key} 同比趋势缺失`).toBeTruthy();
      expect(lastValue(current)).toBe(currentValue);
      expect(previous?.name).toContain('环比基准');
      expect(yoy?.name).toContain('同比');

      const prevValue = lastValue(previous);
      const yoyValue = lastValue(yoy);
      expect(prevValue).not.toBeNull();
      expect(yoyValue).not.toBeNull();
      if (currentValue === null || prevValue === null || yoyValue === null || prevValue === 0 || yoyValue === 0) continue;

      const derivedMom = ((currentValue - prevValue) / prevValue) * 100;
      const derivedYoy = ((currentValue - yoyValue) / yoyValue) * 100;
      if (kpi.comparison.mom.value !== null) {
        expect(Math.abs(kpi.comparison.mom.value - derivedMom)).toBeLessThanOrEqual(0.1);
      }
      if (kpi.comparison.yoy.value !== null) {
        expect(Math.abs(kpi.comparison.yoy.value - derivedYoy)).toBeLessThanOrEqual(0.1);
      }

      if (key !== 'overall') {
        const row = energy.media.find((item) => item.medium === key);
        expect(row, `${range}/${key} 明细缺失`).toBeTruthy();
        expect(row?.mom).toBe(kpi.comparison.mom.value);
        expect(row?.yoy).toBe(kpi.comparison.yoy.value);
        expect(row?.unitConsumption).toBe(currentValue);
      }
    }
  });
});
