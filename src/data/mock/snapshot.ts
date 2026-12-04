import {
  ENERGY_DAILY,
  PRODUCTS,
  UNITS_BASE,
  WORKSHOP_ENERGY_WEIGHTS,
  ALARM_DEFS,
  BATCH_DEFS,
  MAJOR_HAZARD_DEFS,
  PERMIT_DEFS,
  type ProductBase,
  type UnitBase,
} from './facts';
import {
  FACTOR_VERSION,
  energyFactors,
  mediumMeta,
  overallEnergyTarget,
  type EnergyMediumKey,
} from '../../config/energyFactors';
import { THRESHOLD_VERSION, thresholds, type EmissionKey } from '../../config/thresholds';
import type {
  Alarm,
  AlarmLevel,
  Batch,
  BatchStatus,
  DataMeta,
  Emission,
  HazardSummary,
  HazardWorkshopRow,
  MajorHazard,
  Permit,
  RangeKey,
  SafetyExceedSummary,
  Status,
  TrendPoint,
  TrendSeries,
  UnitLoad,
} from '../types';
import {
  DAY_MS,
  HOUR_MS,
  businessDateKey,
  getTimeWindow,
  toBusinessIso,
  type TimeWindow,
} from '../../metrics/time';
import { clamp, formatNumber, round, safeDiv, sum } from '../../metrics/format';
import {
  cycleVariance,
  dateVariance,
  hashString,
  mediumVariance,
  mulberry32,
  randomBetween,
  randomInt,
} from '../../metrics/random';
import {
  evaluateEmission,
  evaluateEnergy,
  evaluateMajorHazard,
  evaluatePlanCompletion,
  evaluateUnitLoad,
} from '../../metrics/status';
import { WORKSHOPS } from '../../config/navigation';

export interface ProductComputed extends ProductBase {
  actual: number;
  plan: number;
  capacity: number;
  completionRate: number | null;
  status: Status;
  prevActual: number;
  prevPlan: number;
  prevCapacity: number;
  prevCompletionRate: number | null;
  yoyActual: number;
  yoyPlan: number;
  yoyCapacity: number;
  yoyCompletionRate: number | null;
}

export interface UnitComputed extends UnitBase {
  loadPct: number;
  prevLoadPct: number;
  yoyLoadPct: number;
  actual: number;
  plan: number;
  capacity: number;
  prevActual: number;
  prevPlan: number;
  prevCapacity: number;
  yoyActual: number;
  yoyPlan: number;
  yoyCapacity: number;
  yieldRate: number | null;
  prevYieldRate: number | null;
  yoyYieldRate: number | null;
  status: Status;
  trend: TrendPoint[];
}

export interface EnergyComputed {
  key: EnergyMediumKey;
  label: string;
  consumption: number;
  consumptionUnit: string;
  unitConsumption: number | null;
  unitConsumptionUnit: string;
  target: number;
  yoy: number | null;
  mom: number | null;
  status: Status;
  factorKgce: number;
  totalKgce: number;
  prevUnitConsumption: number | null;
  yoyUnitConsumption: number | null;
  trendSeries: TrendSeries[];
}

export interface Snapshot {
  meta: DataMeta;
  window: TimeWindow;
  cycleId: number;
  empty: boolean;
  products: ProductComputed[];
  units: UnitComputed[];
  plantOutput: number;
  plantPlan: number;
  plantCapacity: number;
  plantOutputPrev: number;
  plantOutputYoy: number;
  plantPlanPrev: number;
  plantPlanYoy: number;
  plantCapacityPrev: number;
  plantCapacityYoy: number;
  batches: Batch[];
  alarms: Alarm[];
  alarmTrend: TrendSeries[];
  productionTrend: TrendSeries[];
  hazards: HazardSummary;
  permits: Permit[];
  majorHazards: MajorHazard[];
  emissions: Emission[];
  exceedSummary: SafetyExceedSummary;
  energy: {
    media: EnergyComputed[];
    intensity: number | null;
    prevIntensity: number | null;
    yoyIntensity: number | null;
    totalKgce: number;
    structure: Array<{ medium: EnergyMediumKey; label: string; valueKgce: number; share: number }>;
    workshops: Array<{ workshop: string; totalKgce: number; unitConsumption: number | null; status: Status }>;
    trends: TrendSeries[];
  };
}

function roundOrZero(value: number, precision: number): number {
  return round(value, precision) ?? 0;
}

function splitTotal(total: number, weights: number[]): number[] {
  const safeTotal = Math.max(0, Math.round(total));
  const weightSum = sum(weights);
  if (safeTotal === 0 || weightSum <= 0) return weights.map(() => 0);
  const raw = weights.map((weight) => (safeTotal * weight) / weightSum);
  const result = raw.map((value) => Math.floor(value));
  let remainder = safeTotal - sum(result);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);
  let cursor = 0;
  while (remainder > 0) {
    result[order[cursor % order.length].index] += 1;
    remainder -= 1;
    cursor += 1;
  }
  return result;
}

function buildProductionTrend(
  window: TimeWindow,
  total: number,
  totalPlan: number,
  seed: string,
): TrendSeries[] {
  const count = Math.max(1, window.pointTimes.length);
  const rng = mulberry32(hashString(seed));
  const actualWeights = Array.from({ length: count }, () => 0.75 + rng() * 0.5);
  const planWeights = Array.from({ length: count }, () => 0.92 + rng() * 0.16);
  const actualWeightSum = sum(actualWeights);
  const planWeightSum = sum(planWeights);
  const points = window.pointTimes.map((time, index) => ({
    time: toBusinessIso(time),
    actual: (total * actualWeights[index]) / actualWeightSum,
    plan: (totalPlan * planWeights[index]) / planWeightSum,
  }));
  return [
    {
      id: 'prod-actual',
      name: '实际产量',
      unit: 't',
      groupId: 'production-plan',
      points: points.map((point) => ({ time: point.time, value: round(point.actual, 1) })),
    },
    {
      id: 'prod-plan',
      name: '计划产量',
      unit: 't',
      groupId: 'production-plan',
      points: points.map((point) => ({ time: point.time, value: round(point.plan, 1) })),
    },
  ];
}

function buildAlarmTrend(window: TimeWindow, seed: string): TrendSeries[] {
  const levels: Array<{ key: AlarmLevel; name: string; unit: string }> = [
    { key: 'critical', name: '紧急', unit: '条' },
    { key: 'major', name: '重要', unit: '条' },
    { key: 'minor', name: '一般', unit: '条' },
    { key: 'info', name: '提示', unit: '条' },
  ];
  const monthly = window.range === 'month';
  const ranges: Record<AlarmLevel, [number, number]> = monthly
    ? { critical: [0, 2], major: [1, 4], minor: [2, 8], info: [3, 10] }
    : { critical: [0, 1], major: [0, 2], minor: [1, 3], info: [1, 3] };
  const counters: Record<AlarmLevel, number[]> = { critical: [], major: [], minor: [], info: [] };
  for (const level of levels) {
    const rng = mulberry32(hashString(`${seed}|${level.key}`));
    counters[level.key] = window.pointTimes.map(() => randomInt(rng, ranges[level.key][0], ranges[level.key][1]));
  }
  // 保证统计期内每个等级至少出现一次，便于图例核对。
  for (const level of levels) {
    if (sum(counters[level.key]) === 0) counters[level.key][0] = 1;
  }
  return levels.map((level) => ({
    id: `alarm-${level.key}`,
    name: level.name,
    unit: level.unit,
    level: level.key,
    stack: 'alarm',
    groupId: 'alarm',
    points: window.pointTimes.map((time, index) => ({
      time: toBusinessIso(time),
      value: counters[level.key][index],
    })),
  }));
}

function buildUnitTrend(nowMs: number, loadPct: number, seed: string): TrendPoint[] {
  const rng = mulberry32(hashString(seed));
  return Array.from({ length: 12 }, (_, index) => {
    const time = nowMs - (11 - index) * 30 * 60 * 1000;
    const drift = randomBetween(rng, -2.4, 2.4);
    return {
      time: toBusinessIso(time),
      value: round(clamp(loadPct + drift, 30, 108), 1),
    };
  });
}

function buildBatches(window: TimeWindow, cycleId: number): Batch[] {
  const compactDate = businessDateKey(window.nowMs).replace(/-/g, '');
  const rng = mulberry32(hashString(`batch|${businessDateKey(window.nowMs)}|${window.range}|${cycleId}`));
  return BATCH_DEFS.map((definition) => {
    const startAt = window.nowMs - definition.startHoursAgo * HOUR_MS;
    const eta = window.nowMs + definition.etaHoursFromNow * HOUR_MS;
    const plannedElapsed = eta > startAt ? ((window.nowMs - startAt) / (eta - startAt)) * 100 : 100;
    const expected = clamp(plannedElapsed, 0, 100);
    let progress: number;
    if (definition.state === 'completed') {
      progress = 100;
    } else if (definition.state === 'delayed') {
      progress = clamp(expected - randomBetween(rng, 8, 16), 2, 98);
    } else {
      progress = clamp(expected + randomBetween(rng, -2, 2.5), 2, 97);
    }
    const status: BatchStatus = progress >= 100 ? 'completed' : progress < expected - 5 ? 'delayed' : 'running';
    // 先确定最终计划量，再用同一分母计算完成量与展示进度，三者必须可互相复核。
    const planQty = roundOrZero(
      definition.planQty * (1 + (dateVariance(businessDateKey(window.nowMs), 'batch') - 1) * 0.3),
      1,
    );
    const displayProgress = roundOrZero(progress, 1);
    return {
      id: `B-${compactDate}-${definition.suffix}`,
      product: definition.product,
      unitId: definition.unitId,
      workshopId: definition.workshopId,
      unit: UNITS_BASE.find((unit) => unit.id === definition.unitId)?.name ?? definition.unitId,
      planQty,
      completedQty: status === 'completed' ? planQty : roundOrZero((planQty * displayProgress) / 100, 1),
      progress: status === 'completed' ? 100 : displayProgress,
      startAt: toBusinessIso(startAt),
      eta: toBusinessIso(eta),
      status,
    };
  }).sort((a, b) => {
    const order: Record<BatchStatus, number> = { delayed: 0, running: 1, completed: 2 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return new Date(a.eta).getTime() - new Date(b.eta).getTime();
  });
}

function buildAlarms(window: TimeWindow): Alarm[] {
  const compactDate = businessDateKey(window.nowMs).replace(/-/g, '');
  const levelOrder: Record<AlarmLevel, number> = { critical: 0, major: 1, minor: 2, info: 3 };
  return ALARM_DEFS.map((definition, index) => ({
    id: `ALM-${compactDate}-${String(index + 1).padStart(3, '0')}`,
    level: definition.level,
    title: definition.title,
    area: definition.area,
    unit: definition.unit,
    source: definition.source,
    occurredAt: toBusinessIso(window.nowMs - definition.offsetMinutes * 60 * 1000),
    status: 'active' as const,
    description: definition.description,
    suggestion: definition.suggestion,
    metric: definition.metric,
  })).sort((a, b) => {
    if (levelOrder[a.level] !== levelOrder[b.level]) return levelOrder[a.level] - levelOrder[b.level];
    return new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
  });
}

const HAZARD_BASE: Record<RangeKey, { total: number; due: number; overdue: number }> = {
  shift: { total: 18, due: 12, overdue: 1 },
  day: { total: 44, due: 36, overdue: 4 },
  month: { total: 58, due: 48, overdue: 4 },
};

function buildHazards(window: TimeWindow): HazardSummary {
  const base = HAZARD_BASE[window.range];
  const weights = [0.36, 0.31, 0.2, 0.13];
  const workshopNames = [...WORKSHOPS.map((workshop) => workshop.name), '公用工程'];
  const totals = splitTotal(base.total, weights);
  const dues = splitTotal(base.due, weights);
  const overdues = splitTotal(base.overdue, weights);
  const byWorkshop: HazardWorkshopRow[] = workshopNames.map((workshop, index) => {
    const due = dues[index];
    const overdue = overdues[index];
    const rectified = Math.max(0, due - overdue);
    return {
      workshop,
      total: totals[index],
      due,
      rectified,
      overdue,
      rate: due > 0 ? roundOrZero((rectified / due) * 100, 1) : null,
    };
  });
  const rectified = base.due - base.overdue;
  return {
    total: base.total,
    due: base.due,
    rectified,
    overdue: base.overdue,
    rate: base.due > 0 ? roundOrZero((rectified / base.due) * 100, 1) : null,
    byWorkshop,
  };
}

function buildPermits(window: TimeWindow): Permit[] {
  const compactDate = businessDateKey(window.nowMs).replace(/-/g, '');
  return PERMIT_DEFS.map((definition, index) => {
    const validTo = window.nowMs + definition.expiresInMinutes * 60 * 1000;
    return {
      id: `PT-${compactDate}-${String(index + 1).padStart(2, '0')}`,
      type: definition.type,
      area: definition.area,
      owner: definition.owner,
      validFrom: toBusinessIso(window.nowMs - 2 * HOUR_MS),
      validTo: toBusinessIso(validTo),
      status: definition.expiresInMinutes <= 0 ? 'expired' : definition.status,
      expiresInMinutes: definition.expiresInMinutes,
    };
  });
}

function buildMajorHazards(window: TimeWindow): MajorHazard[] {
  const compactDate = businessDateKey(window.nowMs).replace(/-/g, '');
  return MAJOR_HAZARD_DEFS.map((definition, index) => {
    const status = evaluateMajorHazard(
      definition.onlinePoints,
      definition.totalPoints,
      definition.heartbeatOffsetMinutes,
    );
    return {
      id: `MH-${compactDate}-${String(index + 1).padStart(2, '0')}`,
      name: definition.name,
      level: definition.level,
      status,
      onlinePoints: definition.onlinePoints,
      totalPoints: definition.totalPoints,
      lastHeartbeat: toBusinessIso(window.nowMs - definition.heartbeatOffsetMinutes * 60 * 1000),
    };
  });
}

const EMISSION_BASE: Record<RangeKey, Record<EmissionKey, number>> = {
  shift: { COD: 44.6, ammonia: 4.2, SO2: 30.1, NOx: 44 },
  day: { COD: 47.2, ammonia: 4.8, SO2: 34.2, NOx: 48.6 },
  month: { COD: 51.3, ammonia: 5.4, SO2: 36.4, NOx: 52.2 },
};

const EMISSION_EXCEEDS: Record<RangeKey, Record<EmissionKey, number>> = {
  shift: { COD: 0, ammonia: 0, SO2: 0, NOx: 0 },
  day: { COD: 0, ammonia: 0, SO2: 0, NOx: 0 },
  month: { COD: 2, ammonia: 1, SO2: 2, NOx: 2 },
};

const WASTEWATER_EXCEEDS: Record<RangeKey, number> = { shift: 0, day: 0, month: 2 };
const WASTEGAS_EXCEEDS: Record<RangeKey, number> = { shift: 0, day: 0, month: 3 };

function buildEmissions(window: TimeWindow, cycleId: number): { emissions: Emission[]; summary: SafetyExceedSummary } {
  const dateKey = businessDateKey(window.nowMs);
  const rng = mulberry32(hashString(`emission|${dateKey}|${window.range}|${cycleId}`));
  const keys: EmissionKey[] = ['COD', 'ammonia', 'SO2', 'NOx'];
  const emissions = keys.map((key) => {
    const config = thresholds.emissions[key];
    let value = EMISSION_BASE[window.range][key] * (0.98 + rng() * 0.035);
    if (window.range === 'month') {
      value = Math.max(value, config.limit * 1.025);
    } else {
      value = Math.min(value, config.limit * 0.99);
    }
    value = roundOrZero(value, 2);
    const status = evaluateEmission(value, config.limit, config.warning);
    const trend = Array.from({ length: 12 }, (_, index) => {
      const time = window.nowMs - (11 - index) * (window.range === 'month' ? DAY_MS : HOUR_MS);
      const offset = index === 11 ? 0 : randomBetween(rng, -config.limit * 0.06, config.limit * 0.06);
      return { time: toBusinessIso(time), value: roundOrZero(Math.max(0, value + offset), 2) };
    });
    const rawExceed = EMISSION_EXCEEDS[window.range][key];
    const exceedCount = status === 'danger' ? Math.max(1, rawExceed) : rawExceed;
    return {
      pollutant: key,
      label: config.label,
      value,
      unit: config.unit,
      limit: config.limit,
      warningLimit: config.warning,
      status,
      exceedCount,
      trend,
    } satisfies Emission;
  });
  return {
    emissions,
    summary: {
      wastewater: WASTEWATER_EXCEEDS[window.range],
      wasteGas: WASTEGAS_EXCEEDS[window.range],
      byPollutant: {
        COD: emissions.find((item) => item.pollutant === 'COD')?.exceedCount ?? 0,
        ammonia: emissions.find((item) => item.pollutant === 'ammonia')?.exceedCount ?? 0,
        SO2: emissions.find((item) => item.pollutant === 'SO2')?.exceedCount ?? 0,
        NOx: emissions.find((item) => item.pollutant === 'NOx')?.exceedCount ?? 0,
      },
    },
  };
}

interface EnergyBuildResult {
  media: EnergyComputed[];
  intensity: number | null;
  prevIntensity: number | null;
  yoyIntensity: number | null;
  totalKgce: number;
  structure: Array<{ medium: EnergyMediumKey; label: string; valueKgce: number; share: number }>;
  workshops: Array<{ workshop: string; totalKgce: number; unitConsumption: number | null; status: Status }>;
  trends: TrendSeries[];
}

function buildEnergy(
  window: TimeWindow,
  cycleId: number,
  plantOutput: number,
  plantOutputPrev: number,
  plantOutputYoy: number,
  factors: { curr: number; prev: number; yoy: number },
): EnergyBuildResult {
  const dateKey = businessDateKey(window.nowMs);
  const prevDateKey = businessDateKey(window.prevStartMs);
  const yoyDateKey = businessDateKey(window.yoyStartMs);
  const mediaKeys: EnergyMediumKey[] = ['water', 'electricity', 'steam', 'gas'];
  // 不同统计范围对应不同运行区间，单耗本身也应有合理差异（不是只有总量缩放）。
  const rangeAdjust: Record<RangeKey, number> = { shift: 1.018, day: 1, month: 0.985 };
  const rangeFactor = rangeAdjust[window.range];
  const currentDemand: Record<EnergyMediumKey, number> = {
    water: 0,
    electricity: 0,
    steam: 0,
    gas: 0,
  };
  const prevDemand: Record<EnergyMediumKey, number> = { water: 0, electricity: 0, steam: 0, gas: 0 };
  const yoyDemand: Record<EnergyMediumKey, number> = { water: 0, electricity: 0, steam: 0, gas: 0 };

  for (const key of mediaKeys) {
    currentDemand[key] =
      ENERGY_DAILY[key] * window.elapsedDays * factors.curr * mediumVariance(key, dateKey, cycleId) * rangeFactor;
    prevDemand[key] =
      ENERGY_DAILY[key] * window.prevElapsedDays * factors.prev * mediumVariance(key, prevDateKey, 0) * rangeFactor;
    yoyDemand[key] =
      ENERGY_DAILY[key] * window.yoyElapsedDays * factors.yoy * mediumVariance(key, yoyDateKey, 0) * rangeFactor;
  }

  const totalKgce = sum(mediaKeys.map((key) => currentDemand[key] * energyFactors[key]));
  const prevTotalKgce = sum(mediaKeys.map((key) => prevDemand[key] * energyFactors[key]));
  const yoyTotalKgce = sum(mediaKeys.map((key) => yoyDemand[key] * energyFactors[key]));
  // 分母为 0 时保持 null，由渲染层显示“—”，不用 0 冒充无数据。
  const intensity = plantOutput > 0 ? roundOrZero(totalKgce / plantOutput, 1) : null;
  const prevIntensity = plantOutputPrev > 0 ? roundOrZero(prevTotalKgce / plantOutputPrev, 1) : null;
  const yoyIntensity = plantOutputYoy > 0 ? roundOrZero(yoyTotalKgce / plantOutputYoy, 1) : null;

  const media: EnergyComputed[] = mediaKeys.map((key) => {
    const meta = mediumMeta[key];
    const consumption = currentDemand[key];
    const unitConsumption =
      plantOutput > 0 ? roundOrZero(consumption / plantOutput, meta.unitConsumptionPrecision) : null;
    const prevUnit =
      plantOutputPrev > 0 ? roundOrZero(prevDemand[key] / plantOutputPrev, meta.unitConsumptionPrecision) : null;
    const yoyUnit =
      plantOutputYoy > 0 ? roundOrZero(yoyDemand[key] / plantOutputYoy, meta.unitConsumptionPrecision) : null;
    // KPI、明细表、趋势图的比较基准必须来自同一组当前/上期/同期单耗，不做二次偏移。
    const mom =
      unitConsumption !== null && prevUnit !== null && prevUnit !== 0
        ? roundOrZero(((unitConsumption - prevUnit) / prevUnit) * 100, 1)
        : null;
    const yoy =
      unitConsumption !== null && yoyUnit !== null && yoyUnit !== 0
        ? roundOrZero(((unitConsumption - yoyUnit) / yoyUnit) * 100, 1)
        : null;
    return {
      key,
      label: meta.label,
      consumption: roundOrZero(consumption, meta.precision),
      consumptionUnit: meta.consumptionUnit,
      unitConsumption,
      unitConsumptionUnit: meta.unitConsumptionUnit,
      target: meta.target,
      yoy,
      mom,
      status: evaluateEnergy(unitConsumption, meta.target),
      factorKgce: energyFactors[key],
      totalKgce: roundOrZero(consumption * energyFactors[key], 1),
      prevUnitConsumption: prevUnit,
      yoyUnitConsumption: yoyUnit,
      trendSeries: buildEnergyTrend(
        window,
        key,
        unitConsumption,
        prevUnit,
        yoyUnit,
        meta.trendName,
        meta.unitConsumptionUnit,
        meta.target,
      ),
    };
  });

  const rawShares = mediaKeys.map((key) => currentDemand[key] * energyFactors[key]);
  const rawTotal = sum(rawShares);
  const shares = rawShares.map((value) => (rawTotal > 0 ? roundOrZero((value / rawTotal) * 100, 1) : 0));
  const shareDiff = roundOrZero(100 - sum(shares), 1);
  if (shares.length > 0) shares[shares.length - 1] = roundOrZero(shares[shares.length - 1] + shareDiff, 1);
  const structure = mediaKeys.map((key, index) => ({
    medium: key,
    label: mediumMeta[key].label,
    valueKgce: roundOrZero(rawShares[index], 1),
    share: shares[index],
  }));

  const workshopOutput: Record<string, number> = {
    refining: sum(
      PRODUCTS.filter((product) => product.workshopId === 'refining' && product.isFinal).map(
        (product) => product.dailyActual * window.elapsedDays * factors.curr,
      ),
    ),
    chemical: sum(
      PRODUCTS.filter((product) => product.workshopId === 'chemical' && product.isFinal).map(
        (product) => product.dailyActual * window.elapsedDays * factors.curr,
      ),
    ),
    power: sum(
      PRODUCTS.filter((product) => product.workshopId === 'power').map(
        (product) => product.dailyActual * window.elapsedDays * factors.curr,
      ),
    ),
  };
  const workshopWeights = [WORKSHOP_ENERGY_WEIGHTS.refining, WORKSHOP_ENERGY_WEIGHTS.chemical, WORKSHOP_ENERGY_WEIGHTS.power];
  const workshopTotals = splitTotal(roundOrZero(totalKgce, 0), workshopWeights);
  const workshopNames: Record<string, string> = {
    refining: '炼油车间',
    chemical: '化工车间',
    power: '动力车间',
  };
  const workshops = ['refining', 'chemical', 'power']
    .map((key) => {
      const total = workshopTotals[['refining', 'chemical', 'power'].indexOf(key)] ?? 0;
      const output = workshopOutput[key] ?? 0;
      const unitConsumption = output > 0 ? roundOrZero(total / output, 1) : null;
      return {
        workshop: workshopNames[key],
        totalKgce: total,
        unitConsumption,
        status: evaluateEnergy(unitConsumption, overallEnergyTarget),
      };
    })
    .sort((a, b) => b.totalKgce - a.totalKgce);

  const trends: TrendSeries[] = [];
  for (const item of media) {
    trends.push(...item.trendSeries);
  }
  trends.push(
    ...buildEnergyTrend(
      window,
      'overall',
      intensity,
      prevIntensity,
      yoyIntensity,
      '综合能耗',
      'kgce/t',
      overallEnergyTarget,
    ),
  );

  return { media, intensity, prevIntensity, yoyIntensity, totalKgce, structure, workshops, trends };
}

function trendPrecision(unit: string): number {
  return unit === 'kgce/t' || unit === 'kWh/t' || unit === 'Nm³/t' ? 1 : 3;
}

function buildTrendPoints(
  pointTimes: number[],
  baseline: number | null,
  precision: number,
  noiseFor: (index: number) => number,
): TrendPoint[] {
  if (baseline === null) {
    return pointTimes.map((time) => ({ time: toBusinessIso(time), value: null }));
  }
  const count = pointTimes.length;
  return pointTimes.map((time, index) => ({
    time: toBusinessIso(time),
    value:
      index === count - 1
        ? roundOrZero(baseline, precision)
        : roundOrZero(Math.max(0, baseline * (1 + noiseFor(index))), precision),
  }));
}

function buildEnergyTrend(
  window: TimeWindow,
  key: string,
  current: number | null,
  previous: number | null,
  yoy: number | null,
  name: string,
  unit: string,
  target: number,
): TrendSeries[] {
  const rng = mulberry32(hashString(`energy-trend|${key}|${businessDateKey(window.nowMs)}|${window.range}`));
  const precision = trendPrecision(unit);
  const currentPoints = buildTrendPoints(window.pointTimes, current, precision, () =>
    randomBetween(rng, -0.035, 0.035),
  );
  const previousPoints = buildTrendPoints(window.pointTimes, previous, precision, () =>
    randomBetween(rng, -0.03, 0.03),
  );
  const yoyPoints = buildTrendPoints(window.pointTimes, yoy, precision, () =>
    randomBetween(rng, -0.028, 0.028),
  );
  return [
    {
      id: `energy-current-${key}`,
      name,
      unit,
      groupId: `energy-${key}`,
      target,
      points: currentPoints,
    },
    {
      id: `energy-previous-${key}`,
      name: `${name}（环比基准）`,
      unit,
      groupId: `energy-${key}`,
      points: previousPoints,
    },
    {
      id: `energy-yoy-${key}`,
      name: `${name}（同比）`,
      unit,
      groupId: `energy-${key}`,
      points: yoyPoints,
    },
  ];
}

export function buildSnapshot(range: RangeKey, cycleId: number, now: Date = new Date()): Snapshot {
  const window = getTimeWindow(now, range);
  const dateKey = businessDateKey(window.nowMs);
  const prevDateKey = businessDateKey(window.prevStartMs);
  const yoyDateKey = businessDateKey(window.yoyStartMs);
  const curr = dateVariance(dateKey) * cycleVariance(cycleId);
  const prev = dateVariance(prevDateKey);
  const yoy = dateVariance(yoyDateKey);
  const scale = window.elapsedDays;
  const prevScale = window.prevElapsedDays;
  const yoyScale = window.yoyElapsedDays;

  const products: ProductComputed[] = PRODUCTS.map((product) => {
    const actual = product.dailyActual * scale * curr;
    const plan = product.dailyPlan * scale;
    const capacity = product.dailyCapacity * scale;
    const prevActual = product.dailyActual * prevScale * prev;
    const prevPlan = product.dailyPlan * prevScale;
    const prevCapacity = product.dailyCapacity * prevScale;
    const yoyActual = product.dailyActual * yoyScale * yoy;
    const yoyPlan = product.dailyPlan * yoyScale;
    const yoyCapacity = product.dailyCapacity * yoyScale;
    const completionRate = safeDiv(actual, plan) !== null ? roundOrZero((actual / plan) * 100, 1) : null;
    const prevCompletionRate = prevPlan > 0 ? roundOrZero((prevActual / prevPlan) * 100, 1) : null;
    const yoyCompletionRate = yoyPlan > 0 ? roundOrZero((yoyActual / yoyPlan) * 100, 1) : null;
    return {
      ...product,
      actual: roundOrZero(actual, 1),
      plan: roundOrZero(plan, 1),
      capacity: roundOrZero(capacity, 1),
      completionRate,
      status: evaluatePlanCompletion(completionRate),
      prevActual: roundOrZero(prevActual, 1),
      prevPlan: roundOrZero(prevPlan, 1),
      prevCapacity: roundOrZero(prevCapacity, 1),
      prevCompletionRate,
      yoyActual: roundOrZero(yoyActual, 1),
      yoyPlan: roundOrZero(yoyPlan, 1),
      yoyCapacity: roundOrZero(yoyCapacity, 1),
      yoyCompletionRate,
    };
  });

  const units: UnitComputed[] = UNITS_BASE.map((unit) => {
    const currentDateFactor = dateVariance(dateKey, `load-${unit.id}`);
    const prevDateFactor = dateVariance(prevDateKey, `load-${unit.id}`);
    const yoyDateFactor = dateVariance(yoyDateKey, `load-${unit.id}`);
    const loadPct = roundOrZero(clamp(unit.baseLoad * currentDateFactor * (0.985 + (cycleVariance(cycleId) - 1) * 0.9), 45, 105), 1);
    const prevLoadPct = roundOrZero(clamp(unit.baseLoad * prevDateFactor, 45, 105), 1);
    const yoyLoadPct = roundOrZero(clamp(unit.baseLoad * yoyDateFactor, 45, 105), 1);
    const actual = unit.targetOutputDaily * scale * curr * (loadPct / unit.baseLoad);
    const plan = unit.dailyPlan * scale;
    const capacity = unit.designCapacity * scale;
    const prevActual = unit.targetOutputDaily * prevScale * prev * (prevLoadPct / unit.baseLoad);
    const prevPlan = unit.dailyPlan * prevScale;
    const prevCapacity = unit.designCapacity * prevScale;
    const yoyActual = unit.targetOutputDaily * yoyScale * yoy * (yoyLoadPct / unit.baseLoad);
    const yoyPlan = unit.dailyPlan * yoyScale;
    const yoyCapacity = unit.designCapacity * yoyScale;
    const yieldRate = unit.rawInputDaily > 0 ? roundOrZero((unit.targetOutputDaily / unit.rawInputDaily) * 100 * (loadPct / unit.baseLoad), 1) : null;
    const prevYieldRate = unit.rawInputDaily > 0 ? roundOrZero((unit.targetOutputDaily / unit.rawInputDaily) * 100 * (prevLoadPct / unit.baseLoad), 1) : null;
    const yoyYieldRate = unit.rawInputDaily > 0 ? roundOrZero((unit.targetOutputDaily / unit.rawInputDaily) * 100 * (yoyLoadPct / unit.baseLoad), 1) : null;
    return {
      ...unit,
      loadPct,
      prevLoadPct,
      yoyLoadPct,
      actual: roundOrZero(actual, 1),
      plan: roundOrZero(plan, 1),
      capacity: roundOrZero(capacity, 1),
      prevActual: roundOrZero(prevActual, 1),
      prevPlan: roundOrZero(prevPlan, 1),
      prevCapacity: roundOrZero(prevCapacity, 1),
      yoyActual: roundOrZero(yoyActual, 1),
      yoyPlan: roundOrZero(yoyPlan, 1),
      yoyCapacity: roundOrZero(yoyCapacity, 1),
      yieldRate,
      prevYieldRate,
      yoyYieldRate,
      status: evaluateUnitLoad(loadPct),
      trend: buildUnitTrend(window.nowMs, loadPct, `unit-trend|${unit.id}|${dateKey}|${range}`),
    };
  });

  const finalProducts = products.filter((product) => product.isFinal);
  const plantOutput = roundOrZero(sum(finalProducts.map((product) => product.actual)), 1);
  const plantPlan = roundOrZero(sum(finalProducts.map((product) => product.plan)), 1);
  const plantCapacity = roundOrZero(sum(finalProducts.map((product) => product.capacity)), 1);
  const plantOutputPrev = roundOrZero(sum(finalProducts.map((product) => product.prevActual)), 1);
  const plantOutputYoy = roundOrZero(sum(finalProducts.map((product) => product.yoyActual)), 1);
  const plantPlanPrev = roundOrZero(sum(finalProducts.map((product) => product.prevPlan)), 1);
  const plantPlanYoy = roundOrZero(sum(finalProducts.map((product) => product.yoyPlan)), 1);
  const plantCapacityPrev = roundOrZero(sum(finalProducts.map((product) => product.prevCapacity)), 1);
  const plantCapacityYoy = roundOrZero(sum(finalProducts.map((product) => product.yoyCapacity)), 1);

  const energy = buildEnergy(window, cycleId, plantOutput, plantOutputPrev, plantOutputYoy, { curr, prev, yoy });
  const exhaust = buildEmissions(window, cycleId);

  const generatedAt = toBusinessIso(window.nowMs);
  const meta: DataMeta = {
    schemaVersion: '1.0',
    generatedAt,
    businessDate: dateKey,
    range,
    cycleId,
    sources: ['mock'],
    thresholdVersion: THRESHOLD_VERSION,
    factorVersion: FACTOR_VERSION,
    isMock: true,
  };

  return {
    meta,
    window,
    cycleId,
    empty: false,
    products,
    units,
    plantOutput,
    plantPlan,
    plantCapacity,
    plantOutputPrev,
    plantOutputYoy,
    plantPlanPrev,
    plantPlanYoy,
    plantCapacityPrev,
    plantCapacityYoy,
    batches: buildBatches(window, cycleId),
    alarms: buildAlarms(window),
    alarmTrend: buildAlarmTrend(window, `alarm-trend|${dateKey}|${range}|${cycleId}`),
    productionTrend: buildProductionTrend(
      window,
      plantOutput,
      plantPlan,
      `production-trend|${dateKey}|${range}|${cycleId}`,
    ),
    hazards: buildHazards(window),
    permits: buildPermits(window),
    majorHazards: buildMajorHazards(window),
    emissions: exhaust.emissions,
    exceedSummary: exhaust.summary,
    energy: {
      media: energy.media,
      intensity: energy.intensity,
      prevIntensity: energy.prevIntensity,
      yoyIntensity: energy.yoyIntensity,
      totalKgce: roundOrZero(energy.totalKgce, 1),
      structure: energy.structure,
      workshops: energy.workshops,
      trends: energy.trends,
    },
  };
}

export function snapshotMeta(snapshot: Snapshot, empty = false): DataMeta {
  return empty ? { ...snapshot.meta, empty: true } : snapshot.meta;
}

export function formatSnapshotRange(snapshot: Snapshot): string {
  return `${snapshot.window.label} · ${formatNumber(snapshot.plantOutput, 1)} t`;
}

export function alarmLevelWeight(level: AlarmLevel): number {
  return { critical: 0, major: 1, minor: 2, info: 3 }[level];
}

export function unitLoadLabel(unit: UnitLoad): string {
  return `${unit.name} ${formatNumber(unit.loadPct, 1)}%`;
}
