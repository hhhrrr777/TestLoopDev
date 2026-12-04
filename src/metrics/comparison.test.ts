import { describe, expect, it } from 'vitest';
import {
  buildComparison,
  comparisonValue,
  directionOf,
  isFavorable,
  isUnfavorable,
  percentageChange,
  percentagePointChange,
} from './comparison';

describe('同比 / 环比计算', () => {
  it('数量类使用相对百分比，对照期为 0 返回 null', () => {
    expect(percentageChange(110, 100)).toBe(10);
    expect(percentageChange(90, 100)).toBe(-10);
    expect(percentageChange(100, 0)).toBeNull();
    expect(percentageChange(100, null)).toBeNull();
    expect(percentageChange(null, 100)).toBeNull();
  });

  it('比率类使用百分点差值，不能用相对百分比冒充', () => {
    expect(percentagePointChange(91.2, 88.9)).toBe(2.3);
    expect(percentagePointChange(88.9, 91.2)).toBe(-2.3);
    const comparison = buildComparison(91.2, 88.9, 90.1, 'pp');
    expect(comparison.mom).toEqual({ value: 2.3, unit: 'pp', direction: 'up' });
    expect(comparison.yoy).toEqual({ value: 1.1, unit: 'pp', direction: 'up' });
  });

  it('数量类对比返回 % 单位', () => {
    const comparison = buildComparison(120, 100, 80, '%');
    expect(comparison.mom).toEqual({ value: 20, unit: '%', direction: 'up' });
    expect(comparison.yoy).toEqual({ value: 50, unit: '%', direction: 'up' });
  });

  it('变化为 0 记为持平，缺失记为 na', () => {
    expect(directionOf(0)).toBe('flat');
    expect(directionOf(0.001)).toBe('flat');
    expect(directionOf(null)).toBe('na');
    expect(comparisonValue(null, '%').direction).toBe('na');
  });

  it('语义色由 higherIsBetter 决定：报警/能耗上升为负向', () => {
    expect(isFavorable('up', true)).toBe(true);
    expect(isUnfavorable('up', true)).toBe(false);
    expect(isFavorable('up', false)).toBe(false);
    expect(isUnfavorable('up', false)).toBe(true);
    expect(isFavorable('down', false)).toBe(true);
    expect(isFavorable('flat', true)).toBe(false);
  });
});
