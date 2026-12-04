import { thresholds } from '../config/thresholds';
import type { Status } from '../data/types';
import { isFiniteNumber } from './format';

export interface ThresholdBand {
  normal: number;
  warning: number;
}

export function evaluateBand(value: number | null | undefined, band: ThresholdBand): Status {
  if (!isFiniteNumber(value)) return 'empty';
  if (value >= band.normal) return 'normal';
  if (value >= band.warning) return 'warning';
  return 'danger';
}

export function evaluateUnitLoad(value: number | null | undefined): Status {
  return evaluateBand(value, thresholds.unitLoad);
}

export function evaluatePlanCompletion(value: number | null | undefined): Status {
  return evaluateBand(value, thresholds.planCompletion);
}

export function evaluateHazardRate(value: number | null | undefined): Status {
  return evaluateBand(value, thresholds.hazardRectification);
}

export function evaluateCapacityUtilization(value: number | null | undefined): Status {
  return evaluateBand(value, thresholds.capacityUtilization);
}

export function evaluateYield(value: number | null | undefined): Status {
  if (!isFiniteNumber(value)) return 'empty';
  if (value >= thresholds.yield.target) return 'normal';
  if (value >= thresholds.yield.target - thresholds.yield.warningOffset) return 'warning';
  return 'danger';
}

export function evaluateAlarmCount(value: number | null | undefined): Status {
  if (!isFiniteNumber(value)) return 'empty';
  if (value <= 0) return 'normal';
  if (value <= thresholds.alarmCount.warning) return 'warning';
  return 'danger';
}

export function evaluateEmission(value: number | null | undefined, limit: number, warning: number): Status {
  if (!isFiniteNumber(value)) return 'empty';
  if (value > limit) return 'danger';
  if (value > warning) return 'warning';
  return 'normal';
}

export function evaluateEnergy(value: number | null | undefined, target: number): Status {
  if (!isFiniteNumber(value) || !isFiniteNumber(target) || target <= 0) return 'empty';
  if (value > target * thresholds.energyIntensity.dangerRatio) return 'danger';
  if (value > target) return 'warning';
  return 'normal';
}

export function evaluatePermit(expiresInMinutes: number): Status {
  if (expiresInMinutes <= 0) return 'danger';
  if (expiresInMinutes <= thresholds.permit.warningMinutes) return 'warning';
  return 'normal';
}

export const STATUS_TEXT: Record<Status, string> = {
  normal: '正常',
  warning: '预警',
  danger: '报警',
  offline: '离线',
  unknown: '未知',
  empty: '无数据',
};

export const STATUS_ICON: Record<Status, string> = {
  normal: '✓',
  warning: '!',
  danger: '⚠',
  offline: '⛓',
  unknown: '?',
  empty: '—',
};

export function statusTextFor(status: Status, override?: string): string {
  return override ?? STATUS_TEXT[status];
}
