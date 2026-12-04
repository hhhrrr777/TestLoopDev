import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  HOUR_MS,
  businessDateKey,
  formatAxisTime,
  formatDateTime,
  getTimeWindow,
  parseBusinessIso,
  toBusinessIso,
} from './time';

const now = new Date('2026-12-04T06:20:00Z'); // 2026-12-04 14:20 Asia/Shanghai

describe('getTimeWindow（Asia/Shanghai）', () => {
  it('日范围：当日 00:00 至当前时刻，1 小时粒度', () => {
    const window = getTimeWindow(now, 'day');
    expect(toBusinessIso(window.startMs)).toBe('2026-12-04T00:00:00+08:00');
    expect(window.elapsedMs).toBe(14 * HOUR_MS + 20 * 60 * 1000);
    expect(window.pointTimes).toHaveLength(15);
    expect(window.label).toBe('今日（截至 14:20）');
    expect(toBusinessIso(window.prevStartMs)).toBe('2026-12-03T00:00:00+08:00');
    expect(toBusinessIso(window.yoyStartMs)).toBe('2025-12-04T00:00:00+08:00');
    expect(window.prevElapsedDays).toBeCloseTo(window.elapsedDays, 8);
  });

  it('班范围：白班 08:00–16:00，15 分钟粒度', () => {
    const window = getTimeWindow(now, 'shift');
    expect(toBusinessIso(window.startMs)).toBe('2026-12-04T08:00:00+08:00');
    expect(window.shiftName).toBe('白班');
    expect(window.label).toBe('白班（08:00–16:00，截至 14:20）');
    expect(window.pointTimes).toHaveLength(26);
    expect(toBusinessIso(window.prevStartMs)).toBe('2026-12-04T00:00:00+08:00');
    expect(toBusinessIso(window.yoyStartMs)).toBe('2025-12-04T08:00:00+08:00');
  });

  it('月范围：1 日至当前时刻（MTD），1 天粒度', () => {
    const window = getTimeWindow(now, 'month');
    expect(toBusinessIso(window.startMs)).toBe('2026-12-01T00:00:00+08:00');
    expect(window.pointTimes).toHaveLength(4);
    expect(window.label).toBe('本月（12-01–12-04 14:20）');
    expect(toBusinessIso(window.prevStartMs)).toBe('2026-11-01T00:00:00+08:00');
    expect(toBusinessIso(window.yoyStartMs)).toBe('2025-12-01T00:00:00+08:00');
  });

  it.each([
    ['2026-12-04T00:00:00+08:00', 0, '00:00'],
    ['2026-12-04T07:59:00+08:00', 0, '00:00'],
    ['2026-12-04T08:00:00+08:00', 1, '08:00'],
    ['2026-12-04T15:59:00+08:00', 1, '08:00'],
    ['2026-12-04T16:00:00+08:00', 2, '16:00'],
    ['2026-12-04T23:59:00+08:00', 2, '16:00'],
  ])('班次边界 %s', (iso, expectedIndex, startTime) => {
    const ms = parseBusinessIso(iso);
    const window = getTimeWindow(new Date(ms - 8 * HOUR_MS), 'shift');
    expect(window.shiftIndex).toBe(expectedIndex);
    expect(toBusinessIso(window.startMs)).toBe(`2026-12-04T${startTime}:00+08:00`);
  });

  it('班次开始不足 15 分钟时至少生成 1 个数据点', () => {
    const ms = parseBusinessIso('2026-12-04T08:05:00+08:00');
    const window = getTimeWindow(new Date(ms - 8 * HOUR_MS), 'shift');
    expect(window.elapsedMs).toBe(5 * 60 * 1000);
    expect(window.pointTimes).toHaveLength(1);
  });

  it('月初第 1 天：环比窗口已过时长为 0', () => {
    const ms = parseBusinessIso('2026-12-01T00:00:00+08:00');
    const window = getTimeWindow(new Date(ms - 8 * HOUR_MS), 'month');
    expect(window.elapsedMs).toBe(0);
    expect(window.prevElapsedMs).toBe(0);
    expect(window.pointTimes).toHaveLength(1);
  });

  it('3 月 31 日环比上月时截断到上月最后一日，避免半月比整月', () => {
    const ms = parseBusinessIso('2026-03-31T10:00:00+08:00');
    const window = getTimeWindow(new Date(ms - 8 * HOUR_MS), 'month');
    expect(toBusinessIso(window.prevStartMs)).toBe('2026-02-01T00:00:00+08:00');
    expect(toBusinessIso(window.prevEndMs)).toBe('2026-03-01T00:00:00+08:00');
    expect(window.prevElapsedMs).toBe(28 * DAY_MS);
  });

  it('闰年 2 月 29 日同比取上年 2 月最后一日', () => {
    const ms = parseBusinessIso('2028-02-29T10:00:00+08:00');
    const window = getTimeWindow(new Date(ms - 8 * HOUR_MS), 'month');
    expect(toBusinessIso(window.yoyStartMs)).toBe('2027-02-01T00:00:00+08:00');
    expect(businessDateKey(window.yoyStartMs)).toBe('2027-02-01');
  });
});

describe('时间格式化', () => {
  it('ISO 8601 带 +08:00，展示为 YYYY-MM-DD HH:mm:ss', () => {
    const ms = parseBusinessIso('2026-12-04T14:20:31+08:00');
    expect(toBusinessIso(ms)).toBe('2026-12-04T14:20:31+08:00');
    expect(formatDateTime('2026-12-04T14:20:31+08:00')).toBe('2026-12-04 14:20:31');
    expect(formatAxisTime('2026-12-04T14:20:31+08:00', 'day')).toBe('14:20');
    expect(formatAxisTime('2026-12-04T14:20:31+08:00', 'month')).toBe('12-04');
    expect(formatDateTime('bad-value')).toBe('—');
  });
});
