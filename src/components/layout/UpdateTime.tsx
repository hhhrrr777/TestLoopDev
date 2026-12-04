import { useAppContext } from '../../state/appContext';
import { formatDateTime } from '../../metrics/time';

export function UpdateTime() {
  const { meta, phase, isRefreshing, isLoading } = useAppContext();
  const text = isRefreshing
    ? '更新中…'
    : isLoading || phase === 'loading'
      ? '加载中…'
      : meta
        ? formatDateTime(meta.generatedAt)
        : '—';
  return (
    <div className="update-time" aria-live="off">
      <span className="update-time__label">数据更新时间</span>
      <span className="update-time__value">{text}</span>
    </div>
  );
}

export function SimulationBadge() {
  return (
    <span className="sim-badge" title="当前展示为内置模拟数据，不代表真实生产数据">
      <span className="sim-badge__dot" aria-hidden="true" />
      模拟数据 · 非真实生产数据
    </span>
  );
}
