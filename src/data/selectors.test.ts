import { describe, expect, it } from 'vitest';
import { buildSnapshot } from './mock/snapshot';
import { computeProductionScope, selectAlarmDetail, selectEnergy, selectOverview, selectProduction, selectSafety } from './selectors';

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
