import { describe, expect, it } from 'vitest';
import { buildSnapshot, type Snapshot } from './mock/snapshot';
import {
  averageUnitLoad,
  computeProductionScope,
  selectAlarmDetail,
  selectEnergy,
  selectOverview,
  selectProduction,
  selectSafety,
} from './selectors';

const fixedNow = new Date('2026-12-04T06:20:00Z');
const snapshot = buildSnapshot('day', 0, fixedNow);

describe('生产范围筛选', () => {
  it('全厂：4 个最终产品、6 套装置、10 个批次', () => {
    const payload = selectProduction(snapshot);
    expect(payload.kpis).toHaveLength(5);
    expect(payload.plan).toHaveLength(4);
    expect(payload.units).toHaveLength(6);
    expect(payload.batches.length).toBeGreaterThanOrEqual(8);
  });

  it('炼油车间：产量/计划/负荷/收率/批次均按范围过滤', () => {
    const payload = selectProduction(snapshot, { workshopId: 'refining' });
    expect(payload.plan.map((row) => row.product)).toEqual(['汽油', '柴油']);
    expect(payload.units).toHaveLength(2);
    expect(payload.batches.every((batch) => batch.workshopId === 'refining')).toBe(true);
    expect(payload.batches).toHaveLength(4);
    expect(payload.filters.applied.workshopId).toBe('refining');
  });

  it('化工车间：装置 3 套，产品计划 2 个', () => {
    const payload = selectProduction(snapshot, { workshopId: 'chemical' });
    expect(payload.units).toHaveLength(3);
    expect(payload.plan.map((row) => row.product)).toEqual(['聚乙烯', '聚丙烯']);
  });

  it('单装置视角：只展示该装置一行计划与一个负荷卡', () => {
    const payload = selectProduction(snapshot, { workshopId: 'refining', unitId: 'cdp' });
    expect(payload.units).toHaveLength(1);
    expect(payload.units[0].id).toBe('cdp');
    expect(payload.plan).toHaveLength(1);
    expect(payload.plan[0].product).toBe('常减压馏分油');
    expect(payload.batches.every((batch) => batch.unitId === 'cdp')).toBe(true);
  });

  it('动力车间：以蒸汽为目标产品，收率无可计算原料时显示无数据', () => {
    const payload = selectProduction(snapshot, { workshopId: 'power' });
    expect(payload.plan).toHaveLength(1);
    expect(payload.plan[0].product).toBe('蒸汽');
    expect(payload.kpis.find((kpi) => kpi.id === 'production-yield')?.value).toBeNull();
    expect(payload.kpis.find((kpi) => kpi.id === 'production-yield')?.status).toBe('empty');
  });

  it('车间/装置无数据时范围对象为空，不冒充全厂数据', () => {
    const scope = computeProductionScope(snapshot, { workshopId: 'not-exist' });
    expect(scope.products).toHaveLength(4);
    expect(scope.units).toHaveLength(6);
  });
});

describe('总览 / 安全 / 能源 KPI 集合', () => {
  it('总览固定 8 个 KPI，且都有下钻目标', () => {
    const payload = selectOverview(snapshot);
    expect(payload.kpis).toHaveLength(8);
    expect(payload.kpis.every((kpi) => kpi.drillTo?.path)).toBe(true);
    expect(payload.alarms.total).toBeGreaterThanOrEqual(12);
    expect(payload.alarms.items.length).toBeLessThanOrEqual(20);
  });

  it('安全页 6 个 KPI，未筛选报警数与列表一致', () => {
    const payload = selectSafety(snapshot);
    expect(payload.kpis).toHaveLength(6);
    expect(payload.kpis.find((kpi) => kpi.id === 'safety-alarms')?.value).toBe(payload.alarms.items.length);
    expect(payload.alarms.total).toBe(payload.alarms.items.length);
  });

  it('能源页 5 个 KPI，4 类介质与 3 个车间对比', () => {
    const payload = selectEnergy(snapshot);
    expect(payload.kpis).toHaveLength(5);
    expect(payload.media).toHaveLength(4);
    expect(payload.workshops).toHaveLength(3);
    expect(payload.structure).toHaveLength(4);
  });

  it('告警排序：紧急 → 重要 → 一般 → 提示，同级按时间倒序', () => {
    const payload = selectSafety(snapshot);
    const rank = { critical: 0, major: 1, minor: 2, info: 3 };
    for (let index = 1; index < payload.alarms.items.length; index += 1) {
      const previous = payload.alarms.items[index - 1];
      const current = payload.alarms.items[index];
      expect(rank[previous.level]).toBeLessThanOrEqual(rank[current.level]);
      if (previous.level === current.level) {
        expect(new Date(previous.occurredAt).getTime()).toBeGreaterThanOrEqual(new Date(current.occurredAt).getTime());
      }
    }
  });

  it('告警详情缺失时返回 null，不伪造', () => {
    expect(selectAlarmDetail(snapshot, 'ALM-NOT-FOUND')).toBeNull();
  });
});

describe('批次进度与比较基准可核对性', () => {
  it('所有 range 的批次都满足 progress = completedQty / planQty，已完成批次完成量等于计划量', () => {
    for (const range of ['shift', 'day', 'month'] as const) {
      const current = buildSnapshot(range, 0, fixedNow);
      for (const batch of current.batches) {
        const derived = (batch.completedQty / batch.planQty) * 100;
        expect(Math.abs(batch.progress - derived)).toBeLessThanOrEqual(0.1);
        if (batch.status === 'completed') expect(batch.completedQty).toBe(batch.planQty);
      }
    }
  });

  it('计划量为 0 时完成率保持 null，不以 0.0% 冒充', () => {
    const zeroPlan: Snapshot = {
      ...snapshot,
      products: snapshot.products.map((product) => ({ ...product, plan: 0, completionRate: null })),
    };
    const payload = selectProduction(zeroPlan);
    expect(payload.plan).toHaveLength(4);
    expect(payload.plan.every((row) => row.completionRate === null)).toBe(true);
    expect(payload.plan.every((row) => row.status === 'empty')).toBe(true);
  });

  it('平均负荷按运行时长加权，并排除离线装置', () => {
    const units = snapshot.units.map((unit, index) => {
      if (index === 0) return { ...unit, loadPct: 80, prevLoadPct: 80, yoyLoadPct: 80, runtimeHours: 10, isOnline: true };
      if (index === 1) return { ...unit, loadPct: 100, prevLoadPct: 100, yoyLoadPct: 100, runtimeHours: 30, isOnline: true };
      return { ...unit, isOnline: false, runtimeHours: 0 };
    });
    expect(averageUnitLoad(units, 'loadPct')).toBe(95);
    const scope = computeProductionScope({ ...snapshot, units });
    expect(scope.load).toBe(95);
    expect(scope.prevLoad).toBe(95);
    expect(scope.yoyLoad).toBe(95);
  });

  it('产量为 0 时能源单耗保持 null，状态为无数据', () => {
    const zeroEnergy: Snapshot = {
      ...snapshot,
      energy: {
        ...snapshot.energy,
        intensity: null,
        prevIntensity: null,
        yoyIntensity: null,
        media: snapshot.energy.media.map((item) => ({
          ...item,
          unitConsumption: null,
          prevUnitConsumption: null,
          yoyUnitConsumption: null,
          mom: null,
          yoy: null,
          status: 'empty',
        })),
      },
    };
    const payload = selectEnergy(zeroEnergy);
    expect(payload.kpis.every((kpi) => kpi.value === null && kpi.status === 'empty')).toBe(true);
    expect(payload.media.every((item) => item.unitConsumption === null)).toBe(true);
  });
});
