import type { ComparisonValue } from '../../data/types';
import { directionArrow, directionText, isFavorable, isUnfavorable } from '../../metrics/comparison';
import { formatNumber } from '../../metrics/format';

interface ComparisonTextProps {
  label: '同比' | '环比';
  value: ComparisonValue;
  higherIsBetter: boolean;
}

export function ComparisonText({ label, value, higherIsBetter }: ComparisonTextProps) {
  if (value.value === null || value.direction === 'na') {
    return (
      <span className="cmp cmp--muted" title={`${label}：暂无同期数据`}>
        <span className="cmp__label">{label}</span>
        <span className="cmp__value">—</span>
      </span>
    );
  }
  const flat = value.direction === 'flat';
  const tone = flat
    ? 'cmp__value--flat'
    : isFavorable(value.direction, higherIsBetter)
      ? 'cmp__value--good'
      : isUnfavorable(value.direction, higherIsBetter)
        ? 'cmp__value--bad'
        : 'cmp__value--flat';
  const suffix = value.unit === 'pp' ? ' pp' : '%';
  const spoken = `${label}${directionText(value.direction)}${formatNumber(Math.abs(value.value), 1)}${value.unit === 'pp' ? '百分点' : '百分比'}`;
  return (
    <span className="cmp" title={spoken}>
      <span className="cmp__label">{label}</span>
      <span className={`cmp__value ${tone}`} aria-label={spoken}>
        {flat ? (
          '持平'
        ) : (
          <>
            <span aria-hidden="true">{directionArrow(value.direction)}</span>
            {formatNumber(Math.abs(value.value), 1)}
            {suffix}
          </>
        )}
      </span>
    </span>
  );
}
