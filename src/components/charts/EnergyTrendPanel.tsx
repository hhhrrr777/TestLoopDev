import { useMemo, useState } from 'react';
import type { EnergyMediumKey } from '../../config/energyFactors';
import type { RangeKey, TrendSeries } from '../../data/types';
import { mediaColors, colors } from '../../theme/tokens';
import { formatNumber } from '../../metrics/format';
import { useReducedMotion } from '../../state/useReducedMotion';
import { Panel } from '../common/Panel';
import { EmptyState } from '../common/States';
import { EChart } from './EChart';
import { energyTrendOption } from './chartOptions';

type EnergyTab = 'overall' | EnergyMediumKey;

const TABS: Array<{ key: EnergyTab; label: string; name: string }> = [
  { key: 'overall', label: '综合', name: '综合能耗' },
  { key: 'water', label: '水', name: '水单耗' },
  { key: 'electricity', label: '电', name: '电单耗' },
  { key: 'steam', label: '汽', name: '汽单耗' },
  { key: 'gas', label: '气', name: '气单耗' },
];

interface EnergyTrendPanelProps {
  trends: TrendSeries[];
  range: RangeKey;
  className?: string;
  id?: string;
  highlighted?: boolean;
  subtitle?: string;
}

export function EnergyTrendPanel({ trends, range, className, id, highlighted, subtitle }: EnergyTrendPanelProps) {
  const [tab, setTab] = useState<EnergyTab>('overall');
  const reduced = useReducedMotion();
  const current = trends.find((series) => series.id === `energy-current-${tab}`);
  const previous = trends.find((series) => series.id === `energy-previous-${tab}`);
  const yoy = trends.find((series) => series.id === `energy-yoy-${tab}`);
  const target = current?.target ?? 0;
  const unit = current?.unit ?? '';
  const color = tab === 'overall' ? colors.accent : mediaColors[tab];
  const precision = unit === 't/t' ? 3 : 1;
  const lastValue = current?.points[current.points.length - 1]?.value ?? null;
  const previousValue = previous?.points[previous.points.length - 1]?.value ?? null;
  const yoyValue = yoy?.points[yoy.points.length - 1]?.value ?? null;
  const hasData = Boolean(current && current.points.some((point) => point.value !== null));
  const option = useMemo(
    () => energyTrendOption(current, previous, yoy, target, color, range, !reduced),
    [current, previous, yoy, target, color, range, reduced],
  );
  const summary = hasData
    ? `当前 ${formatNumber(lastValue, precision)} ${unit} · 目标 ${formatNumber(target, precision)} ${unit} · 环比基准 ${formatNumber(
        previousValue,
        precision,
      )} ${unit} · 同比 ${formatNumber(yoyValue, precision)} ${unit}`
    : '当前范围暂无数据';
  const ariaLabel = `${TABS.find((item) => item.key === tab)?.name ?? '能源'}趋势，${summary}。`;

  return (
    <Panel
      id={id}
      className={className}
      highlighted={highlighted}
      title="能源综合能耗趋势"
      unit={unit}
      subtitle={subtitle}
      summary={summary}
      actions={
        <div className="tab-group" role="group" aria-label="能源介质切换">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`tab-button${tab === item.key ? ' is-active' : ''}`}
              aria-pressed={tab === item.key}
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      }
    >
      {hasData ? <EChart option={option} ariaLabel={ariaLabel} /> : <EmptyState compact title="暂无数据" description="当前范围没有能源趋势数据。" />}
    </Panel>
  );
}
