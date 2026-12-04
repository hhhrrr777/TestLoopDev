import type { RangeKey } from '../data/types';

export const TZ_OFFSET_MS = 8 * 60 * 60 * 1000;
export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export interface BusinessParts {
  year: number;
  month: number; // 0-11
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export interface TimeWindow {
  range: RangeKey;
  startMs: number;
  nowMs: number;
  elapsedMs: number;
  elapsedDays: number;
  prevStartMs: number;
  prevEndMs: number;
  prevElapsedMs: number;
  prevElapsedDays: number;
  yoyStartMs: number;
  yoyEndMs: number;
  yoyElapsedMs: number;
  yoyElapsedDays: number;
  bucketMs: number;
  pointTimes: number[];
  label: string;
  shortLabel: string;
  shiftName?: string;
  shiftIndex?: number;
}

/** 当前时刻转换为“UTC getter 即上海墙上时间”的毫秒数。 */
export function toBusinessMs(now: Date | number = new Date()): number {
  const raw = typeof now === 'number' ? now : now.getTime();
  return raw + TZ_OFFSET_MS;
}

export function businessParts(ms: number): BusinessParts {
  const date = new Date(ms);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth(),
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
  };
}

export function makeBusinessMs(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(day, lastDay), hour, minute, second);
}

export function businessDateKey(ms: number): string {
  const parts = businessParts(ms);
  return `${parts.year}-${pad(parts.month + 1)}-${pad(parts.day)}`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function toBusinessIso(ms: number): string {
  const parts = businessParts(ms);
  return `${parts.year}-${pad(parts.month + 1)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}:${pad(
    parts.second,
  )}+08:00`;
}

export function parseBusinessIso(iso: string): number {
  return new Date(iso).getTime() + TZ_OFFSET_MS;
}

export function shiftIndexOfHour(hour: number): number {
  if (hour < 8) return 0;
  if (hour < 16) return 1;
  return 2;
}

export const SHIFT_NAMES = ['夜班', '白班', '中班'] as const;
export const SHIFT_RANGES = ['00:00–08:00', '08:00–16:00', '16:00–24:00'] as const;

function shiftStartMs(parts: BusinessParts): number {
  return makeBusinessMs(parts.year, parts.month, parts.day, shiftIndexOfHour(parts.hour) * 8);
}

function startOfDay(parts: BusinessParts): number {
  return makeBusinessMs(parts.year, parts.month, parts.day);
}

function startOfMonth(parts: BusinessParts): number {
  return makeBusinessMs(parts.year, parts.month, 1);
}

function nextMonthStart(year: number, month: number): number {
  return makeBusinessMs(year, month + 1, 1);
}

function sameDayLastYear(parts: BusinessParts, baseHour = 0): number {
  return makeBusinessMs(parts.year - 1, parts.month, parts.day, baseHour);
}

function formatTime(ms: number): string {
  const parts = businessParts(ms);
  return `${pad(parts.hour)}:${pad(parts.minute)}`;
}

function formatMonthDay(ms: number): string {
  const parts = businessParts(ms);
  return `${pad(parts.month + 1)}-${pad(parts.day)}`;
}

function buildLabel(range: RangeKey, startMs: number, nowMs: number): Pick<TimeWindow, 'label' | 'shortLabel' | 'shiftName' | 'shiftIndex'> {
  const start = businessParts(startMs);
  const endLabel = formatTime(nowMs);
  if (range === 'shift') {
    const index = shiftIndexOfHour(start.hour);
    return {
      label: `${SHIFT_NAMES[index]}（${SHIFT_RANGES[index]}，截至 ${endLabel}）`,
      shortLabel: SHIFT_NAMES[index],
      shiftName: SHIFT_NAMES[index],
      shiftIndex: index,
    };
  }
  if (range === 'day') {
    return { label: `今日（截至 ${endLabel}）`, shortLabel: '今日' };
  }
  return {
    label: `本月（${formatMonthDay(startMs)}–${formatMonthDay(nowMs)} ${endLabel}）`,
    shortLabel: '本月',
  };
}

/**
 * 计算本期窗口、上一周期窗口与去年同期窗口。
 * 所有比较均使用“同已过时长”口径；月范围跨月天数不同时截断到对照月最后一日。
 */
export function getTimeWindow(now: Date | number, range: RangeKey): TimeWindow {
  const nowMs = toBusinessMs(now);
  const parts = businessParts(nowMs);
  let startMs: number;
  let prevStartMs: number;
  let yoyStartMs: number;
  let bucketMs: number;
  let prevLimitMs: number;
  let yoyLimitMs: number;

  if (range === 'shift') {
    startMs = shiftStartMs(parts);
    prevStartMs = startMs - 8 * HOUR_MS;
    yoyStartMs = sameDayLastYear(parts, shiftIndexOfHour(parts.hour) * 8);
    bucketMs = 15 * MINUTE_MS;
    prevLimitMs = prevStartMs + 8 * HOUR_MS;
    yoyLimitMs = yoyStartMs + 8 * HOUR_MS;
  } else if (range === 'day') {
    startMs = startOfDay(parts);
    prevStartMs = startMs - DAY_MS;
    yoyStartMs = sameDayLastYear(parts, 0);
    bucketMs = HOUR_MS;
    prevLimitMs = prevStartMs + DAY_MS;
    yoyLimitMs = yoyStartMs + DAY_MS;
  } else {
    startMs = startOfMonth(parts);
    prevStartMs = makeBusinessMs(parts.year, parts.month - 1, 1);
    yoyStartMs = makeBusinessMs(parts.year - 1, parts.month, 1);
    bucketMs = DAY_MS;
    prevLimitMs = nextMonthStart(parts.year, parts.month - 1);
    yoyLimitMs = nextMonthStart(parts.year - 1, parts.month);
  }

  const elapsedMs = Math.max(0, nowMs - startMs);
  const prevEndMs = Math.min(prevStartMs + elapsedMs, prevLimitMs);
  const yoyEndMs = Math.min(yoyStartMs + elapsedMs, yoyLimitMs);
  const pointCount = Math.max(1, Math.floor(elapsedMs / bucketMs) + 1);
  const pointTimes = Array.from({ length: pointCount }, (_, index) => startMs + index * bucketMs);

  return {
    range,
    startMs,
    nowMs,
    elapsedMs,
    elapsedDays: elapsedMs / DAY_MS,
    prevStartMs,
    prevEndMs,
    prevElapsedMs: Math.max(0, prevEndMs - prevStartMs),
    prevElapsedDays: Math.max(0, prevEndMs - prevStartMs) / DAY_MS,
    yoyStartMs,
    yoyEndMs,
    yoyElapsedMs: Math.max(0, yoyEndMs - yoyStartMs),
    yoyElapsedDays: Math.max(0, yoyEndMs - yoyStartMs) / DAY_MS,
    bucketMs,
    pointTimes,
    ...buildLabel(range, startMs, nowMs),
  };
}

export function rangeDetailLabel(range: RangeKey): string {
  if (range === 'shift') return '当前班次';
  if (range === 'day') return '当日';
  return '本月至今';
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = parseBusinessIso(iso);
  if (!Number.isFinite(ms)) return '—';
  const parts = businessParts(ms);
  return `${parts.year}-${pad(parts.month + 1)}-${pad(parts.day)} ${pad(parts.hour)}:${pad(parts.minute)}:${pad(
    parts.second,
  )}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = parseBusinessIso(iso);
  if (!Number.isFinite(ms)) return '—';
  const parts = businessParts(ms);
  return `${parts.year}-${pad(parts.month + 1)}-${pad(parts.day)}`;
}

export function formatClock(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = parseBusinessIso(iso);
  if (!Number.isFinite(ms)) return '—';
  return formatTime(ms);
}

export function formatAxisTime(iso: string, range: RangeKey): string {
  const ms = parseBusinessIso(iso);
  if (!Number.isFinite(ms)) return '—';
  return range === 'month' ? formatMonthDay(ms) : formatTime(ms);
}

export function formatRangeNowLabel(ms: number): string {
  return formatTime(ms);
}

export function rangeLabelFromMeta(meta: { generatedAt: string; range: RangeKey } | null): string {
  if (!meta) return '';
  return getTimeWindow(new Date(meta.generatedAt).getTime(), meta.range).label;
}

export function rangeLabelFromGeneratedAt(generatedAt: string, range: RangeKey): string {
  return getTimeWindow(new Date(generatedAt).getTime(), range).label;
}

export function formatShortDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = parseBusinessIso(iso);
  if (!Number.isFinite(ms)) return '—';
  const parts = businessParts(ms);
  return `${pad(parts.month + 1)}-${pad(parts.day)} ${pad(parts.hour)}:${pad(parts.minute)}`;
}
