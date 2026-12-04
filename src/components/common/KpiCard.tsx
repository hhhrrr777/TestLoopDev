import type { Kpi } from '../../data/types';
import { formatNumber } from '../../metrics/format';
import { ComparisonText } from './ComparisonText';
import { StatusBadge } from './StatusBadge';

interface KpiCardProps {
  kpi: Kpi;
  onClick?: () => void;
  showTarget?: boolean;
  statusLabel?: string;
}

function statusLabelFor(kpi: Kpi, override?: string): string | undefined {
  if (override) return override;
  if (kpi.id.includes('alarms')) {
    if (kpi.status === 'normal') return '正常';
    return '报警';
  }
  if (kpi.id.startsWith('safety-') && kpi.status === 'normal') return '正常';
  if (kpi.id.startsWith('energy-') && kpi.status === 'danger') return '超标';
  if (kpi.id === 'overview-energy' && kpi.status === 'danger') return '超标';
  return undefined;
}

export function KpiCard({ kpi, onClick, showTarget, statusLabel }: KpiCardProps) {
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
        <span className="kpi-card__drill-hint" aria-hidden="true">
          {interactive ? '下钻 ›' : ''}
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
        <StatusBadge status={kpi.status} label={statusLabelFor(kpi, statusLabel)} compact />
      </div>
      {targetText && <div className="kpi-card__target">{targetText}</div>}
    </>
  );
  const className = `kpi-card kpi-card--${kpi.status}${interactive ? ' kpi-card--button' : ''}`;
  const label = `${kpi.label} ${valueText} ${kpi.unit}，状态${
    statusLabelFor(kpi, statusLabel) ?? kpi.status
  }${interactive ? '，按下可下钻' : ''}`;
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
