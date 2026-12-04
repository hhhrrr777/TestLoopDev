import { thresholds } from '../config/thresholds';
import { overallEnergyTarget } from '../config/energyFactors';
import { UNITS, UNIT_PARENT, WORKSHOPS, isUnitId, isWorkshopId } from '../config/navigation';
import type {
  AlarmCollection,
  AlarmDetailPayload,
  DataMeta,
  EnergyMedium,
  EnergyPayload,
  Kpi,
  OverviewPayload,
  PlanRow,
  ProductionFilters,
  ProductionPayload,
  SafetyPayload,
  Status,
  TrendPoint,
  TrendSeries,
  UnitLoad,
} from '../data/types';
import type { ProductComputed, Snapshot, UnitComputed } from './mock/snapshot';
import { buildComparison, comparisonValue } from '../metrics/comparison';
import { clamp, round, safeDiv, sum } from '../metrics/format';
import {
  evaluateAlarmCount,
  evaluateCapacityUtilization,
  evaluateEnergy,
  evaluateHazardRate,
  evaluatePermit,
  evaluatePlanCompletion,
  evaluateUnitLoad,
  evaluateYield,
} from '../metrics/status';
import { hashString, mulberry32, randomBetween } from '../metrics/random';
import { businessDateKey, toBusinessIso } from '../metrics/time';
import type { ComparisonUnit, ComparisonValue } from '../data/types';

export interface ProductionScope {
  products: ProductComputed[];
  units: UnitComputed[];
  output: number;
  plan: number;
  capacity: number;
  completion: number | null;
  utilization: number | null;
  load: number | null;
  yieldRate: number | null;
  prevOutput: number;
  prevPlan: number;
  prevCapacity: number;
  prevCompletion: number | null;
  prevUtilization: number | null;
  prevLoad: number | null;
  prevYield: number | null;
  yoyOutput: number;
  yoyPlan: number;
  yoyCapacity: number;
  yoyCompletion: number | null;
  yoyUtilization: number | null;
  yoyLoad: number | null;
  yoyYield: number | null;
}

export interface AppliedScope {
  workshopId?: string;
  unitId?: string;
}

const ALARM_PREV = 16;
const ALARM_YOY = 13;

function finishRate(value: number | null): number | null {
  return value === null ? null : round(value, 1);
}

function unitYield(unit: UnitComputed, key: 'actual' | 'prevActual' | 'yoyActual'): number | null {
  if (key === 'actual') return unit.yieldRate;
  if (key === 'prevActual') return unit.prevYieldRate;
  return unit.yoyYieldRate;
}

function weightedYield(units: UnitComputed[], key: 'actual' | 'prevActual' | 'yoyActual'): number | null {
  const processing = units.filter((unit) => unit.rawInputDaily > 0 && unitYield(unit, key) !== null);
  if (processing.length === 0) return null;
  const output = sum(processing.map((unit) => unit[key]));
  const raw = sum(
    processing.map((unit) => {
      const rate = unitYield(unit, key);
      if (!rate || rate <= 0) return 0;
      return unit[key] / (rate / 100);
    }),
  );
  return safeDiv(output, raw) !== null ? roundOrZero((output / raw) * 100, 1) : null;
}

function roundOrZero(value: number, precision: number): number {
  return round(value, precision) ?? 0;
}

/**
 * 平均装置负荷 = Σ(负荷 × 运行时长) ÷ Σ运行时长。
 * 离线装置、运行时长缺失/为 0 的装置不计入分子和分母。
 */
export function averageUnitLoad(
  units: UnitComputed[],
  key: 'loadPct' | 'prevLoadPct' | 'yoyLoadPct',
): number | null {
  const active = units.filter((unit) => unit.isOnline && unit.runtimeHours > 0);
  const totalHours = sum(active.map((unit) => unit.runtimeHours));
  if (active.length === 0 || totalHours <= 0) return null;
  return roundOrZero(sum(active.map((unit) => unit[key] * unit.runtimeHours)) / totalHours, 1);
}

function hazardComparison(rate: number | null): { yoy: ComparisonValue; mom: ComparisonValue } {
  if (rate === null) {
    return { yoy: comparisonValue(null, 'pp'), mom: comparisonValue(null, 'pp') };
  }
  return buildComparison(rate, clamp(rate + 1.1, 0, 100), clamp(rate - 0.6, 0, 100), 'pp');
}

export function computeProductionScope(snapshot: Snapshot, scope: AppliedScope = {}): ProductionScope {
  const validUnit = isUnitId(scope.unitId ?? null) ? scope.unitId : undefined;
  const validWorkshop = isWorkshopId(scope.workshopId ?? null)
    ? scope.workshopId
    : validUnit
      ? UNIT_PARENT[validUnit]
      : undefined;

  let units = snapshot.units;
  if (validUnit) {
    units = snapshot.units.filter((unit) => unit.id === validUnit);
  } else if (validWorkshop) {
    units = snapshot.units.filter((unit) => unit.workshopId === validWorkshop);
  }

  let products: ProductComputed[] = [];
  if (!validUnit) {
    if (validWorkshop) {
      products = snapshot.products.filter(
        (product) => product.workshopId === validWorkshop && (product.isFinal || validWorkshop === 'power'),
      );
    } else {
      products = snapshot.products.filter((product) => product.isFinal);
    }
  }

  const useProducts = products.length > 0;
  const output = useProducts ? sum(products.map((product) => product.actual)) : sum(units.map((unit) => unit.actual));
  const plan = useProducts ? sum(products.map((product) => product.plan)) : sum(units.map((unit) => unit.plan));
  const capacity = useProducts
    ? sum(products.map((product) => product.capacity))
    : sum(units.map((unit) => unit.capacity));
  const prevOutput = useProducts
    ? sum(products.map((product) => product.prevActual))
    : sum(units.map((unit) => unit.prevActual));
  const prevPlan = useProducts ? sum(products.map((product) => product.prevPlan)) : sum(units.map((unit) => unit.prevPlan));
  const prevCapacity = useProducts
    ? sum(products.map((product) => product.prevCapacity))
    : sum(units.map((unit) => unit.prevCapacity));
  const yoyOutput = useProducts
    ? sum(products.map((product) => product.yoyActual))
    : sum(units.map((unit) => unit.yoyActual));
  const yoyPlan = useProducts ? sum(products.map((product) => product.yoyPlan)) : sum(units.map((unit) => unit.yoyPlan));
  const yoyCapacity = useProducts
    ? sum(products.map((product) => product.yoyCapacity))
    : sum(units.map((unit) => unit.yoyCapacity));

  return {
    products,
    units,
    output: roundOrZero(output, 1),
    plan: roundOrZero(plan, 1),
    capacity: roundOrZero(capacity, 1),
    completion: finishRate(safeDiv(output, plan) !== null ? (output / plan) * 100 : null),
    utilization: finishRate(safeDiv(output, capacity) !== null ? (output / capacity) * 100 : null),
    load: averageUnitLoad(units, 'loadPct'),
    yieldRate: weightedYield(units, 'actual'),
    prevOutput: roundOrZero(prevOutput, 1),
    prevPlan: roundOrZero(prevPlan, 1),
    prevCapacity: roundOrZero(prevCapacity, 1),
    prevCompletion: finishRate(safeDiv(prevOutput, prevPlan) !== null ? (prevOutput / prevPlan) * 100 : null),
    prevUtilization: finishRate(
      safeDiv(prevOutput, prevCapacity) !== null ? (prevOutput / prevCapacity) * 100 : null,
    ),
    prevLoad: averageUnitLoad(units, 'prevLoadPct'),
    prevYield: weightedYield(units, 'prevActual'),
    yoyOutput: roundOrZero(yoyOutput, 1),
    yoyPlan: roundOrZero(yoyPlan, 1),
    yoyCapacity: roundOrZero(yoyCapacity, 1),
    yoyCompletion: finishRate(safeDiv(yoyOutput, yoyPlan) !== null ? (yoyOutput / yoyPlan) * 100 : null),
    yoyUtilization: finishRate(
      safeDiv(yoyOutput, yoyCapacity) !== null ? (yoyOutput / yoyCapacity) * 100 : null,
    ),
    yoyLoad: averageUnitLoad(units, 'yoyLoadPct'),
    yoyYield: weightedYield(units, 'yoyActual'),
  };
}

function makeKpi(
  id: string,
  label: string,
  value: number | null,
  unit: string,
  precision: number,
  status: Status,
  comparison: { yoy: { value: number | null; unit: ComparisonUnit; direction: 'up' | 'down' | 'flat' | 'na' }; mom: { value: number | null; unit: ComparisonUnit; direction: 'up' | 'down' | 'flat' | 'na' } },
  options: { higherIsBetter?: boolean; target?: number | null; drillTo?: Kpi['drillTo']; displayValue?: string } = {},
): Kpi {
  return {
    id,
    label,
    value,
    unit,
    precision,
    status,
    higherIsBetter: options.higherIsBetter ?? true,
    comparison,
    target: options.target ?? null,
    drillTo: options.drillTo,
    displayValue: options.displayValue,
  };
}

function buildYieldTrend(scope: ProductionScope, snapshot: Snapshot): TrendSeries[] {
  const current = scope.yieldRate;
  const previous = scope.prevYield;
  const seed = `yield|${snapshot.meta.businessDate}|${snapshot.meta.range}|${scope.products[0]?.id ?? scope.units[0]?.id ?? 'all'}`;
  const rng = mulberry32(hashString(seed));
  const count = Math.max(1, snapshot.window.pointTimes.length);
  const currentPoints: TrendPoint[] = [];
  const previousPoints: TrendPoint[] = [];
  for (let index = 0; index < count; index += 1) {
    const time = toBusinessIso(snapshot.window.pointTimes[index]);
    const currentValue =
      current === null
        ? null
        : roundOrZero(
            index === count - 1 ? current : clamp(current + randomBetween(rng, -0.8, 0.8), 0, 100),
            1,
          );
    const previousValue =
      previous === null
        ? null
        : roundOrZero(
            index === count - 1 ? previous : clamp(previous + randomBetween(rng, -0.7, 0.7), 0, 100),
            1,
          );
    currentPoints.push({ time, value: currentValue });
    previousPoints.push({ time, value: previousValue });
  }
  return [
    {
      id: 'yield-current',
      name: '综合收率',
      unit: '%',
      groupId: 'yield',
      target: thresholds.yield.target,
      points: currentPoints,
    },
    {
      id: 'yield-previous',
      name: '上期收率',
      unit: '%',
      groupId: 'yield',
      points: previousPoints,
    },
  ];
}

function toPlanRows(scope: ProductionScope): PlanRow[] {
  if (scope.products.length > 0) {
    return scope.products.map((product) => ({
      id: product.id,
      product: product.product,
      workshopId: product.workshopId,
      unitId: product.unitId,
      unit: product.unitName,
      planQty: product.plan,
      actualQty: product.actual,
      completionRate: product.completionRate,
      variance: roundOrZero(product.actual - product.plan, 1),
      capacity: product.capacity,
      status: evaluatePlanCompletion(product.completionRate),
    }));
  }
  return scope.units.map((unit) => ({
    id: `unit-${unit.id}`,
    product: unit.productName,
    workshopId: unit.workshopId,
    unitId: unit.id,
    unit: unit.name,
    planQty: unit.plan,
    actualQty: unit.actual,
    completionRate: safeDiv(unit.actual, unit.plan) !== null ? roundOrZero((unit.actual / unit.plan) * 100, 1) : null,
    variance: roundOrZero(unit.actual - unit.plan, 1),
    capacity: unit.capacity,
    status: evaluatePlanCompletion(safeDiv(unit.actual, unit.plan) !== null ? (unit.actual / unit.plan) * 100 : null),
  }));
}

export function selectProduction(snapshot: Snapshot, scope: AppliedScope = {}): ProductionPayload {
  const appliedScope = computeProductionScope(snapshot, scope);
  const validUnit = isUnitId(scope.unitId ?? null) ? scope.unitId : undefined;
  const validWorkshop = isWorkshopId(scope.workshopId ?? null)
    ? scope.workshopId
    : validUnit
      ? UNIT_PARENT[validUnit]
      : undefined;
  const batches = snapshot.batches.filter((batch) => {
    if (validUnit) return batch.unitId === validUnit;
    if (validWorkshop) return batch.workshopId === validWorkshop;
    return true;
  });
  const units: UnitLoad[] = appliedScope.units.map((unit) => ({
    id: unit.id,
    name: unit.name,
    workshop: unit.workshopId,
    workshopName: WORKSHOPS.find((workshop) => workshop.id === unit.workshopId)?.name ?? unit.workshopId,
    productName: unit.productName,
    loadPct: unit.loadPct,
    designCapacity: roundOrZero(unit.designCapacity * snapshot.window.elapsedDays, 1),
    actualThroughput: roundOrZero(unit.designCapacity * (unit.loadPct / 100) * snapshot.window.elapsedDays, 1),
    status: evaluateUnitLoad(unit.loadPct),
    trend: unit.trend,
  }));

  const outputComparison = buildComparison(
    appliedScope.output,
    appliedScope.prevOutput,
    appliedScope.yoyOutput,
    '%',
  );
  const kpis: Kpi[] = [
    makeKpi(
      'production-output',
      '产量',
      appliedScope.output,
      't',
      1,
      evaluatePlanCompletion(appliedScope.completion),
      outputComparison,
      { drillTo: { path: '/production', focus: 'production-plan' } },
    ),
    makeKpi(
      'production-capacity',
      '产能利用率',
      appliedScope.utilization,
      '%',
      1,
      evaluateCapacityUtilization(appliedScope.utilization),
      buildComparison(appliedScope.utilization, appliedScope.prevUtilization, appliedScope.yoyUtilization, 'pp'),
      { target: 90 },
    ),
    makeKpi(
      'production-completion',
      '计划完成率',
      appliedScope.completion,
      '%',
      1,
      evaluatePlanCompletion(appliedScope.completion),
      buildComparison(appliedScope.completion, appliedScope.prevCompletion, appliedScope.yoyCompletion, 'pp'),
      { target: 100 },
    ),
    makeKpi(
      'production-load',
      '平均装置负荷',
      appliedScope.load,
      '%',
      1,
      evaluateUnitLoad(appliedScope.load),
      buildComparison(appliedScope.load, appliedScope.prevLoad, appliedScope.yoyLoad, 'pp'),
      { target: 85 },
    ),
    makeKpi(
      'production-yield',
      '综合收率',
      appliedScope.yieldRate,
      '%',
      1,
      evaluateYield(appliedScope.yieldRate),
      buildComparison(appliedScope.yieldRate, appliedScope.prevYield, appliedScope.yoyYield, 'pp'),
      { target: thresholds.yield.target },
    ),
  ];

  const filters: ProductionFilters = {
    workshops: WORKSHOPS,
    units: UNITS,
    applied: { workshopId: validWorkshop, unitId: validUnit },
  };

  return {
    meta: snapshot.meta,
    kpis,
    units,
    plan: toPlanRows(appliedScope),
    yieldTrend: buildYieldTrend(appliedScope, snapshot),
    batches,
    filters,
  };
}

export function selectOverview(snapshot: Snapshot): OverviewPayload {
  const scope = computeProductionScope(snapshot);
  const activeAlarms = snapshot.alarms.filter((alarm) => alarm.status === 'active');
  const alarmComparison = buildComparison(activeAlarms.length, ALARM_PREV, ALARM_YOY, '%');
  const kpis: Kpi[] = [
    makeKpi(
      'overview-output',
      '产量',
      scope.output,
      't',
      1,
      evaluatePlanCompletion(scope.completion),
      buildComparison(scope.output, scope.prevOutput, scope.yoyOutput, '%'),
      { drillTo: { path: '/production', focus: 'production-plan' } },
    ),
    makeKpi(
      'overview-capacity',
      '产能利用率',
      scope.utilization,
      '%',
      1,
      evaluateCapacityUtilization(scope.utilization),
      buildComparison(scope.utilization, scope.prevUtilization, scope.yoyUtilization, 'pp'),
      { drillTo: { path: '/production', focus: 'production-unit-load' } },
    ),
    makeKpi(
      'overview-completion',
      '计划完成率',
      scope.completion,
      '%',
      1,
      evaluatePlanCompletion(scope.completion),
      buildComparison(scope.completion, scope.prevCompletion, scope.yoyCompletion, 'pp'),
      { drillTo: { path: '/production', focus: 'production-plan' } },
    ),
    makeKpi(
      'overview-load',
      '装置平均负荷',
      scope.load,
      '%',
      1,
      evaluateUnitLoad(scope.load),
      buildComparison(scope.load, scope.prevLoad, scope.yoyLoad, 'pp'),
      { drillTo: { path: '/production', focus: 'production-unit-load' } },
    ),
    makeKpi(
      'overview-yield',
      '综合收率',
      scope.yieldRate,
      '%',
      1,
      evaluateYield(scope.yieldRate),
      buildComparison(scope.yieldRate, scope.prevYield, scope.yoyYield, 'pp'),
      { drillTo: { path: '/production', focus: 'production-yield' } },
    ),
    makeKpi(
      'overview-alarms',
      '实时报警',
      activeAlarms.length,
      '条',
      0,
      evaluateAlarmCount(activeAlarms.length),
      alarmComparison,
      { higherIsBetter: false, drillTo: { path: '/safety', focus: 'safety-alarms' } },
    ),
    makeKpi(
      'overview-hazards',
      '隐患整改率',
      snapshot.hazards.rate,
      '%',
      1,
      evaluateHazardRate(snapshot.hazards.rate),
      hazardComparison(snapshot.hazards.rate),
      { drillTo: { path: '/safety', focus: 'safety-hazards' } },
    ),
    makeKpi(
      'overview-energy',
      '单位产品综合能耗',
      snapshot.energy.intensity,
      'kgce/t',
      1,
      evaluateEnergy(snapshot.energy.intensity, overallEnergyTarget),
      buildComparison(snapshot.energy.intensity, snapshot.energy.prevIntensity, snapshot.energy.yoyIntensity, '%'),
      { higherIsBetter: false, target: overallEnergyTarget, drillTo: { path: '/energy', focus: 'energy-intensity' } },
    ),
  ];

  const alarms: AlarmCollection = {
    items: activeAlarms.slice(0, 20),
    total: activeAlarms.length,
    shown: Math.min(20, activeAlarms.length),
  };

  return {
    meta: snapshot.meta,
    kpis,
    trends: [...snapshot.productionTrend, ...snapshot.alarmTrend, ...snapshot.energy.trends],
    alarms,
  };
}

export function selectSafety(snapshot: Snapshot): SafetyPayload {
  const activeAlarms = snapshot.alarms.filter((alarm) => alarm.status === 'active');
  const onlineHazards = snapshot.majorHazards.filter((hazard) => hazard.status === 'normal').length;
  const expiredPermits = snapshot.permits.filter((permit) => permit.expiresInMinutes <= 0).length;
  const warningPermits = snapshot.permits.filter(
    (permit) => permit.expiresInMinutes > 0 && evaluatePermit(permit.expiresInMinutes) === 'warning',
  ).length;
  const permitStatus: Status = expiredPermits > 0 ? 'danger' : warningPermits > 0 ? 'warning' : 'normal';
  const hazardStatus: Status =
    onlineHazards === snapshot.majorHazards.length
      ? 'normal'
      : onlineHazards === 0
        ? 'danger'
        : 'warning';

  const kpis: Kpi[] = [
    makeKpi(
      'safety-alarms',
      '实时报警',
      activeAlarms.length,
      '条',
      0,
      evaluateAlarmCount(activeAlarms.length),
      buildComparison(activeAlarms.length, ALARM_PREV, ALARM_YOY, '%'),
      { higherIsBetter: false, drillTo: { path: '/safety', focus: 'safety-alarms' } },
    ),
    makeKpi(
      'safety-hazards',
      '隐患整改率',
      snapshot.hazards.rate,
      '%',
      1,
      evaluateHazardRate(snapshot.hazards.rate),
      hazardComparison(snapshot.hazards.rate),
      { drillTo: { path: '/safety', focus: 'safety-hazards' } },
    ),
    makeKpi(
      'safety-permits',
      '作业票在办',
      snapshot.permits.length,
      '张',
      0,
      permitStatus,
      buildComparison(snapshot.permits.length, snapshot.permits.length, snapshot.permits.length, '%'),
      { higherIsBetter: false },
    ),
    makeKpi(
      'safety-major',
      '重大危险源在线',
      onlineHazards,
      '座',
      0,
      hazardStatus,
      buildComparison(onlineHazards, onlineHazards, onlineHazards, '%'),
      { displayValue: `${onlineHazards}/${snapshot.majorHazards.length}` },
    ),
    makeKpi(
      'safety-wastewater',
      '废水超标次数',
      snapshot.exceedSummary.wastewater,
      '次',
      0,
      snapshot.exceedSummary.wastewater > 0 ? 'danger' : 'normal',
      { yoy: comparisonValue(null, '%'), mom: comparisonValue(null, '%') },
      { higherIsBetter: false },
    ),
    makeKpi(
      'safety-wastegas',
      '废气超标次数',
      snapshot.exceedSummary.wasteGas,
      '次',
      0,
      snapshot.exceedSummary.wasteGas > 0 ? 'danger' : 'normal',
      { yoy: comparisonValue(null, '%'), mom: comparisonValue(null, '%') },
      { higherIsBetter: false },
    ),
  ];

  const alarms: AlarmCollection = {
    items: activeAlarms,
    total: activeAlarms.length,
    shown: activeAlarms.length,
  };

  return {
    meta: snapshot.meta,
    kpis,
    alarms,
    alarmTrend: snapshot.alarmTrend,
    hazards: snapshot.hazards,
    permits: snapshot.permits,
    majorHazards: snapshot.majorHazards,
    emissions: snapshot.emissions,
    exceedSummary: snapshot.exceedSummary,
  };
}

export function selectEnergy(snapshot: Snapshot): EnergyPayload {
  const media: EnergyMedium[] = snapshot.energy.media.map((item) => ({
    medium: item.key,
    label: item.label,
    consumption: item.consumption,
    unit: item.consumptionUnit,
    unitConsumption: item.unitConsumption,
    unitConsumptionUnit: item.unitConsumptionUnit,
    target: item.target,
    yoy: item.yoy,
    mom: item.mom,
    status: item.status,
    factorKgce: item.factorKgce,
    totalKgce: item.totalKgce,
  }));

  const overallComparison = buildComparison(
    snapshot.energy.intensity,
    snapshot.energy.prevIntensity,
    snapshot.energy.yoyIntensity,
    '%',
  );
  const kpis: Kpi[] = [
    makeKpi(
      'energy-intensity',
      '单位产品综合能耗',
      snapshot.energy.intensity,
      'kgce/t',
      1,
      evaluateEnergy(snapshot.energy.intensity, overallEnergyTarget),
      overallComparison,
      { higherIsBetter: false, target: overallEnergyTarget },
    ),
    ...snapshot.energy.media.map((item) =>
      makeKpi(
        `energy-${item.key}`,
        `${item.label}单耗`,
        item.unitConsumption,
        item.unitConsumptionUnit,
        item.unitConsumptionUnit === 't/t' ? 3 : 1,
        item.status,
        {
          yoy: comparisonValue(item.yoy, '%'),
          mom: comparisonValue(item.mom, '%'),
        },
        { higherIsBetter: false, target: item.target },
      ),
    ),
  ];

  return {
    meta: snapshot.meta,
    kpis,
    media,
    trend: snapshot.energy.trends,
    structure: snapshot.energy.structure.map((item) => ({
      medium: item.medium,
      label: item.label,
      valueKgce: item.valueKgce,
      share: item.share,
    })),
    workshops: snapshot.energy.workshops.map((item) => ({
      workshop: item.workshop,
      totalKgce: item.totalKgce,
      unitConsumption: item.unitConsumption,
      status: item.status,
    })),
    totalKgce: snapshot.energy.totalKgce,
    intensityTarget: overallEnergyTarget,
  };
}

export function selectAlarmDetail(snapshot: Snapshot, id: string): AlarmDetailPayload | null {
  const alarm = snapshot.alarms.find((item) => item.id === id);
  if (!alarm) return null;
  const generatedAt = new Date(snapshot.meta.generatedAt).getTime();
  const occurredAt = new Date(alarm.occurredAt).getTime();
  return {
    meta: snapshot.meta,
    alarm: {
      ...alarm,
      durationMinutes: Math.max(0, Math.round((generatedAt - occurredAt) / 60000)),
      handlingSuggestion: alarm.suggestion,
      history: [
        { time: alarm.occurredAt, text: '系统采集到越限，自动生成告警记录。' },
        { time: snapshot.meta.generatedAt, text: '当前仍为未恢复状态，等待现场确认。' },
      ],
    },
  };
}

export function currentAlarmCount(snapshot: Snapshot): number {
  return snapshot.alarms.filter((alarm) => alarm.status === 'active').length;
}

export function overviewMeta(snapshot: Snapshot): DataMeta {
  return snapshot.meta;
}

export function energyDateLabel(snapshot: Snapshot): string {
  return businessDateKey(snapshot.window.nowMs);
}

export function selectSeriesById(trend: TrendSeries[], id: string): TrendSeries | undefined {
  return trend.find((series) => series.id === id);
}
