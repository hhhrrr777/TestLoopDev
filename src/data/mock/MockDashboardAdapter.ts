import type {
  AlarmCollection,
  AlarmDetailPayload,
  EnergyPayload,
  Kpi,
  OverviewPayload,
  ProductionPayload,
  QueryContext,
  SafetyPayload,
} from '../types';
import type { DashboardAdapter } from '../types';
import { abortableDelay, DataSourceError } from '../errors';
import { buildSnapshot, type Snapshot } from './snapshot';
import {
  selectAlarmDetail,
  selectEnergy,
  selectOverview,
  selectProduction,
  selectSafety,
} from '../selectors';
import { comparisonValue } from '../../metrics/comparison';
import { businessDateKey } from '../../metrics/time';

export type MockFaultMode = 'none' | 'error' | 'empty' | 'refresh-error';

export interface MockAdapterOptions {
  fault?: MockFaultMode;
  now?: () => Date;
  delayMs?: number;
}

const EMPTY_ALARMS: AlarmCollection = { items: [], total: 0, shown: 0 };

function emptyKpi(kpi: Kpi): Kpi {
  return {
    ...kpi,
    value: null,
    displayValue: undefined,
    status: 'empty',
    comparison: {
      yoy: { ...comparisonValue(null, kpi.comparison.yoy.unit) },
      mom: { ...comparisonValue(null, kpi.comparison.mom.unit) },
    },
  };
}

/**
 * 首版模拟适配器。页面只依赖 DashboardAdapter 接口，替换真实数据源时不改页面。
 * 故障注入只在 mock 适配器构造时读取一次 URL。
 */
export class MockDashboardAdapter implements DashboardAdapter {
  private readonly fault: MockFaultMode;
  private readonly now: () => Date;
  private readonly delayMs: number;
  private readonly cache = new Map<string, Snapshot>();
  private readonly maxCache = 12;

  constructor(options: MockAdapterOptions = {}) {
    this.fault = options.fault ?? 'none';
    this.now = options.now ?? (() => new Date());
    this.delayMs = options.delayMs ?? 120;
  }

  private async prepare(ctx: QueryContext): Promise<Snapshot> {
    await abortableDelay(this.delayMs, ctx.signal);
    if (ctx.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (this.fault === 'error') {
      throw new DataSourceError('MOCK_ERROR', '模拟数据加载失败');
    }
    if (this.fault === 'refresh-error' && ctx.cycleId > 0) {
      throw new DataSourceError('MOCK_ERROR', '模拟刷新失败');
    }
    return this.getSnapshot(ctx.range, ctx.cycleId);
  }

  private getSnapshot(range: QueryContext['range'], cycleId: number): Snapshot {
    // 每个刷新周期至少推进 1 秒，保证更新时间可见变化；同一周期命中缓存保持跨页一致。
    const now = new Date(this.now().getTime() + cycleId * 1000);
    const dateKey = businessDateKey(now.getTime() + 8 * 60 * 60 * 1000);
    const key = `${dateKey}|${range}|${cycleId}`;
    const cached = this.cache.get(key);
    if (cached) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return cached;
    }
    const snapshot = buildSnapshot(range, cycleId, now);
    this.cache.set(key, snapshot);
    if (this.cache.size > this.maxCache) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }
    return snapshot;
  }

  async getOverview(ctx: QueryContext): Promise<OverviewPayload> {
    const snapshot = await this.prepare(ctx);
    const payload = selectOverview(snapshot);
    if (this.fault === 'empty') {
      return {
        ...payload,
        meta: { ...payload.meta, empty: true },
        kpis: payload.kpis.map(emptyKpi),
        trends: [],
        alarms: EMPTY_ALARMS,
      };
    }
    return payload;
  }

  async getProduction(ctx: QueryContext): Promise<ProductionPayload> {
    const snapshot = await this.prepare(ctx);
    const payload = selectProduction(snapshot, { workshopId: ctx.workshopId, unitId: ctx.unitId });
    if (this.fault === 'empty') {
      return {
        ...payload,
        meta: { ...payload.meta, empty: true },
        kpis: payload.kpis.map(emptyKpi),
        units: [],
        plan: [],
        yieldTrend: [],
        batches: [],
      };
    }
    return payload;
  }

  async getSafety(ctx: QueryContext): Promise<SafetyPayload> {
    const snapshot = await this.prepare(ctx);
    const payload = selectSafety(snapshot);
    if (this.fault === 'empty') {
      return {
        ...payload,
        meta: { ...payload.meta, empty: true },
        kpis: payload.kpis.map(emptyKpi),
        alarms: EMPTY_ALARMS,
        alarmTrend: [],
        hazards: {
          total: 0,
          due: 0,
          rectified: 0,
          rate: null,
          overdue: 0,
          byWorkshop: [],
        },
        permits: [],
        majorHazards: [],
        emissions: [],
        exceedSummary: { wastewater: 0, wasteGas: 0, byPollutant: { COD: 0, ammonia: 0, SO2: 0, NOx: 0 } },
      };
    }
    return payload;
  }

  async getEnergy(ctx: QueryContext): Promise<EnergyPayload> {
    const snapshot = await this.prepare(ctx);
    const payload = selectEnergy(snapshot);
    if (this.fault === 'empty') {
      return {
        ...payload,
        meta: { ...payload.meta, empty: true },
        kpis: payload.kpis.map(emptyKpi),
        media: [],
        trend: [],
        structure: [],
        workshops: [],
        totalKgce: 0,
      };
    }
    return payload;
  }

  async getAlarmDetail(id: string, ctx?: { signal?: AbortSignal }): Promise<AlarmDetailPayload> {
    await abortableDelay(Math.min(this.delayMs, 80), ctx?.signal);
    if (ctx?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (this.fault === 'error') throw new DataSourceError('MOCK_ERROR', '模拟数据加载失败');
    for (const snapshot of this.cache.values()) {
      const detail = selectAlarmDetail(snapshot, id);
      if (detail) return detail;
    }
    const fallback = buildSnapshot('day', 0, this.now());
    const detail = selectAlarmDetail(fallback, id);
    if (!detail) throw new DataSourceError('NOT_FOUND', '该告警已恢复或不存在', false);
    return detail;
  }
}
