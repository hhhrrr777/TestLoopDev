import type { ComparisonUnit, ComparisonValue, Direction } from '../data/types';
import { isFiniteNumber, round } from './format';

export function directionOf(value: number | null | undefined): Direction {
  if (!isFiniteNumber(value)) return 'na';
  if (Math.abs(value) < 0.05) return 'flat';
  return value > 0 ? 'up' : 'down';
}

export function comparisonValue(
  value: number | null,
  unit: ComparisonUnit,
): ComparisonValue {
  return { value, unit, direction: directionOf(value) };
}

export function percentageChange(current: number | null, base: number | null): number | null {
  if (!isFiniteNumber(current) || !isFiniteNumber(base) || base === 0) return null;
  return round(((current - base) / Math.abs(base)) * 100, 1);
}

export function percentagePointChange(current: number | null, base: number | null): number | null {
  if (!isFiniteNumber(current) || !isFiniteNumber(base)) return null;
  return round(current - base, 1);
}

export function buildComparison(
  current: number | null,
  prev: number | null,
  yoy: number | null,
  unit: ComparisonUnit,
): { yoy: ComparisonValue; mom: ComparisonValue } {
  const momValue = unit === 'pp' ? percentagePointChange(current, prev) : percentageChange(current, prev);
  const yoyValue = unit === 'pp' ? percentagePointChange(current, yoy) : percentageChange(current, yoy);
  return {
    yoy: comparisonValue(yoyValue, unit),
    mom: comparisonValue(momValue, unit),
  };
}

export function isFavorable(direction: Direction, higherIsBetter: boolean): boolean {
  if (direction === 'flat' || direction === 'na') return false;
  return higherIsBetter ? direction === 'up' : direction === 'down';
}

export function isUnfavorable(direction: Direction, higherIsBetter: boolean): boolean {
  if (direction === 'flat' || direction === 'na') return false;
  return higherIsBetter ? direction === 'down' : direction === 'up';
}

export function directionText(direction: Direction): string {
  if (direction === 'up') return '上升';
  if (direction === 'down') return '下降';
  if (direction === 'flat') return '持平';
  return '暂无同期';
}

export function directionArrow(direction: Direction): string {
  if (direction === 'up') return '↑';
  if (direction === 'down') return '↓';
  if (direction === 'flat') return '→';
  return '—';
}
