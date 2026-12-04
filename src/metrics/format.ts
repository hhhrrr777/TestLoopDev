export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function safeDiv(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (!isFiniteNumber(numerator) || !isFiniteNumber(denominator) || denominator === 0) {
    return null;
  }
  const result = numerator / denominator;
  return Number.isFinite(result) ? result : null;
}

export function round(value: number | null | undefined, precision = 1): number | null {
  if (!isFiniteNumber(value)) return null;
  const factor = 10 ** precision;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function sum(values: Array<number | null | undefined>): number {
  return values.reduce<number>((total, value) => (isFiniteNumber(value) ? total + value : total), 0);
}

export function formatNumber(value: number | null | undefined, precision = 1): string {
  if (!isFiniteNumber(value)) return '—';
  return new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(value);
}

export function formatInteger(value: number | null | undefined): string {
  return formatNumber(value, 0);
}

export function formatSigned(value: number | null | undefined, precision = 1, unit = ''): string {
  if (!isFiniteNumber(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatNumber(value, precision)}${unit}`;
}

export function formatPercent(value: number | null | undefined, precision = 1): string {
  if (!isFiniteNumber(value)) return '—';
  return `${formatNumber(value, precision)}%`;
}

export function displayOrDash(value: number | null | undefined, precision = 1): string {
  return formatNumber(value, precision);
}
