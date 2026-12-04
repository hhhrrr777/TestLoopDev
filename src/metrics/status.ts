import { thresholds } from '../config/thresholds';
import type { AlarmLevel, Status } from '../data/types';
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

/** 重大危险源：心跳超过配置阈值（默认 5 分钟）或全部点位离线时标记离线；缺点位标记部分离线。 */
export function evaluateMajorHazard(
  onlinePoints: number | null | undefined,
  totalPoints: number | null | undefined,
  heartbeatOffsetMinutes: number | null | undefined,
): Status {
  if (
    !isFiniteNumber(onlinePoints) ||
    !isFiniteNumber(totalPoints) ||
    !isFiniteNumber(heartbeatOffsetMinutes) ||
    totalPoints <= 0
  ) {
    return 'empty';
  }
  if (heartbeatOffsetMinutes > thresholds.permit.staleHeartbeatMinutes) return 'offline';
  if (onlinePoints <= 0) return 'offline';
  if (onlinePoints < totalPoints) return 'warning';
  return 'normal';
}

export const STATUS_TEXT: Record<Status, string> = {
  normal: '达标',
  warning: '预警',
  danger: '报警',
  offline: '离线',
  unknown: '未知',
  empty: '无数据',
};

export const ALARM_LEVEL_TEXT: Record<AlarmLevel, string> = {
  critical: '紧急',
  major: '重要',
  minor: '一般',
  info: '提示',
};

/**
 * KPI 可访问名称与可见徽标共用的中文状态文案。
 * 未覆盖的 id 使用通用中文状态，绝不把 normal/danger 等内部枚举暴露给读屏。
 */
export function kpiStatusLabel(id: string, status: Status, override?: string): string {
  if (override) return override;
  if (id.includes('alarms')) {
    if (status === 'normal') return '正常';
    if (status === 'warning') return '关注';
    if (status === 'danger') return '报警';
  }
  if (id.startsWith('energy-') || id === 'overview-energy') {
    if (status === 'normal') return '达标';
    if (status === 'warning') return '预警';
    if (status === 'danger') return '超标';
  }
  if (id.startsWith('safety-') && status === 'normal') return '正常';
  return STATUS_TEXT[status];
}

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
