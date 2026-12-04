import type { Kpi } from '../../data/types';
import { formatNumber } from '../../metrics/format';
import { kpiStatusLabel } from '../../metrics/status';
import { ComparisonText } from './ComparisonText';
import { StatusBadge } from './StatusBadge';

interface KpiCardProps {
  kpi: Kpi;
  onClick?: () => void;
  showTarget?: boolean;
  statusLabel?: string;
}

export function KpiCard({ kpi, onClick, showTarget, statusLabel }: KpiCardProps) {
  const labelText = kpiStatusLabel(kpi.id, kpi.status, statusLabel);
  const valueText = kpi.displayValue ?? formatNumber(kpi.value, kpi.precision);
  const targetText =
    showTarget && kpi.target !== null && kpi.target !== undefined
      ? `目标 ${formatNumber(kpi.target, kpi.precision)}${kpi.unit === '%' ? '%' : ` ${kpi.unit}`}`
      : null;
  const interactive = Boolean(onClick);
  const content = (
    <>
      <div className="kpi-card__label">
        <span>{kpi.label}</span>
        <span className="kpi-card__label-right">
          <span className="kpi-card__drill-hint" aria-hidden="true">
            {interactive ? '下钻 ›' : ''}
          </span>
          <StatusBadge status={kpi.status} label={labelText} compact />
        </span>
      </div>
      <div className="kpi-card__value-row">
        <span className={`kpi-card__value${kpi.value === null ? ' kpi-card__value--empty' : ''}`}>{valueText}</span>
        {kpi.unit && <span className="kpi-card__unit">{kpi.unit}</span>}
      </div>
      <div className="kpi-card__footer">
        <div className="kpi-card__comparisons">
          <ComparisonText label="同比" value={kpi.comparison.yoy} higherIsBetter={kpi.higherIsBetter} />
          <ComparisonText label="环比" value={kpi.comparison.mom} higherIsBetter={kpi.higherIsBetter} />
        </div>
      </div>
      {targetText && <div className="kpi-card__target">{targetText}</div>}
    </>
  );
  const className = `kpi-card kpi-card--${kpi.status}${interactive ? ' kpi-card--button' : ''}`;
  const label = `${kpi.label} ${valueText} ${kpi.unit}，状态${labelText}${interactive ? '，按下可下钻' : ''}`;
  if (interactive) {
    return (
      <button type="button" className={className} onClick={onClick} aria-label={label}>
        {content}
      </button>
    );
  }
  return (
    <div className={className} aria-label={label}>
      {content}
    </div>
  );
}
