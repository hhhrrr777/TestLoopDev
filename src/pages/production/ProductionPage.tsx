import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ProductionPayload, UnitLoad } from '../../data/types';
import { useAppContext } from '../../state/appContext';
import { usePageQuery } from '../../state/usePageQuery';
import { useFocusHighlight } from '../../state/useFocusHighlight';
import { useReducedMotion } from '../../state/useReducedMotion';
import { PageHead } from '../../components/layout/PageHead';
import { PageSkeleton } from '../../components/common/PageSkeleton';
import { ErrorState, EmptyState } from '../../components/common/States';
import { KpiCard } from '../../components/common/KpiCard';
import { Panel } from '../../components/common/Panel';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Sparkline } from '../../components/common/Sparkline';
import { EChart } from '../../components/charts/EChart';
import { planOption, yieldTrendOption } from '../../components/charts/chartOptions';
import { formatNumber } from '../../metrics/format';
import { rangeLabelFromMeta, formatShortDateTime } from '../../metrics/time';
import { statusColors } from '../../theme/tokens';

const UNIT_STATUS_LABEL: Record<string, string> = {
  normal: '正常',
  warning: '预警',
  danger: '报警',
  offline: '离线',
  unknown: '未知',
  empty: '无数据',
};

function UnitCard({ unit, onSelect }: { unit: UnitLoad; onSelect: (unit: UnitLoad) => void }) {
  return (
    <button
      type="button"
      className={`unit-card unit-card--${unit.status}`}
      onClick={() => onSelect(unit)}
      aria-label={`${unit.name}，负荷 ${formatNumber(unit.loadPct, 1)}%，${UNIT_STATUS_LABEL[unit.status] ?? ''}，点击进入该装置视角`}
    >
      <span className="unit-card__top">
        <span className="unit-card__name">{unit.name}</span>
        <StatusBadge status={unit.status} label={UNIT_STATUS_LABEL[unit.status]} compact />
      </span>
      <span className="unit-card__load-row">
        <span className="unit-card__load">{formatNumber(unit.loadPct, 1)}</span>
        <span className="unit-card__load-unit">%</span>
      </span>
      <span className="unit-card__meta">
        <span>设计处理 {formatNumber(unit.designCapacity, 0)} t</span>
        <span>实际加工 {formatNumber(unit.actualThroughput, 0)} t</span>
      </span>
      <span className="unit-card__product">{unit.productName}</span>
      <Sparkline points={unit.trend} color={statusColors[unit.status]} label={`${unit.name}负荷`} />
    </button>
  );
}

export default function ProductionPage() {
  const { data, phase, error, retry } = usePageQuery<ProductionPayload>();
  const { workshopId, unitId, setProductionFilter } = useAppContext();
  const [searchParams] = useSearchParams();
  const focus = searchParams.get('focus');
  const reduced = useReducedMotion();
  const highlighted = useFocusHighlight(focus, Boolean(data));

  const yieldCurrent = data?.yieldTrend.find((series) => series.id === 'yield-current');
  const yieldPrevious = data?.yieldTrend.find((series) => series.id === 'yield-previous');
  const planChart = useMemo(() => (data ? planOption(data.plan, !reduced) : null), [data, reduced]);
  const yieldChart = useMemo(
    () => (data ? yieldTrendOption(yieldCurrent, yieldPrevious, data.meta.range, !reduced) : null),
    [data, yieldCurrent, yieldPrevious, reduced],
  );

  if (phase === 'error') {
    return (
      <div className="page">
        <PageHead title="生产运行" subtitle="全厂" />
        <ErrorState message={error ?? '数据加载失败，请稍后重试'} onRetry={retry} />
      </div>
    );
  }

  if (!data) {
    return <PageSkeleton kpiCount={5} kind="production" />;
  }

  const appliedWorkshop = data.filters.applied.workshopId ?? workshopId;
  const appliedUnit = data.filters.applied.unitId ?? unitId;
  const workshop = data.filters.workshops.find((item) => item.id === appliedWorkshop);
  const unit = data.filters.units.find((item) => item.id === appliedUnit);
  const unitOptions = appliedWorkshop
    ? data.filters.units.filter((item) => item.workshopId === appliedWorkshop)
    : data.filters.units;
  const rangeLabel = rangeLabelFromMeta(data.meta);
  const yieldValue = yieldCurrent?.points[yieldCurrent.points.length - 1]?.value ?? null;
  const hasFilter = Boolean(appliedWorkshop || appliedUnit);
  const emptyAction = hasFilter ? (
    <button type="button" className="btn btn--small" onClick={() => setProductionFilter({})}>
      返回全厂
    </button>
  ) : undefined;

  const selectUnit = (selected: UnitLoad) => {
    setProductionFilter({ workshopId: selected.workshop, unitId: selected.id });
  };

  return (
    <div className="page production-page">
      <PageHead
        title="生产运行"
        eyebrow={rangeLabel}
        subtitle={
          <nav className="breadcrumb" aria-label="面包屑">
            <ol>
              <li>生产运行</li>
              <li aria-current={!workshop ? 'page' : undefined}>{workshop?.name ?? '全厂'}</li>
              {unit ? <li aria-current="page">{unit.name}</li> : null}
            </ol>
          </nav>
        }
        actions={
          <div className="filter-bar">
            <label className="field">
              <span className="field__label">车间</span>
              <select
                className="select"
                value={appliedWorkshop ?? ''}
                onChange={(event) => setProductionFilter({ workshopId: event.target.value || undefined })}
              >
                <option value="">全部车间</option>
                {data.filters.workshops.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field__label">装置</span>
              <select
                className="select"
                value={appliedUnit ?? ''}
                onChange={(event) => {
                  const value = event.target.value || undefined;
                  const parent = data.filters.units.find((item) => item.id === value)?.workshopId;
                  setProductionFilter({ unitId: value, workshopId: parent });
                }}
              >
                <option value="">全部装置</option>
                {unitOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => setProductionFilter({})}
              disabled={!hasFilter}
            >
              返回全厂
            </button>
          </div>
        }
      />
      <div className="kpi-grid kpi-grid--5">
        {data.kpis.map((kpi) => (
          <KpiCard key={kpi.id} kpi={kpi} showTarget={kpi.unit === '%'} />
        ))}
      </div>
      <div className="production-main">
        <Panel
          id="production-unit-load"
          className="production-units"
          title="装置负荷"
          unit="%"
          subtitle={`${data.units.length} 套装置`}
          highlighted={highlighted === 'production-unit-load'}
          summary={
            hasFilter
              ? `当前范围：${unit?.name ?? workshop?.name ?? '全厂'} · 负荷按时长加权`
              : '全厂装置负荷按时长加权平均（离线装置不计入）'
          }
          flush
        >
          {data.units.length > 0 ? (
            <div className="unit-grid">
              {data.units.map((item) => (
                <UnitCard key={item.id} unit={item} onSelect={selectUnit} />
              ))}
            </div>
          ) : (
            <EmptyState title="当前范围暂无装置数据" description="请调整车间或装置筛选。" action={emptyAction} />
          )}
        </Panel>
        <Panel
          id="production-plan"
          className="production-plan"
          title="产量与计划"
          unit="t"
          subtitle="按产品分组"
          highlighted={highlighted === 'production-plan'}
          summary={
            data.plan.length > 0
              ? `计划 ${formatNumber(data.plan.reduce((total, row) => total + row.planQty, 0), 1)} t · 实际 ${formatNumber(
                  data.plan.reduce((total, row) => total + row.actualQty, 0),
                  1,
                )} t`
              : '当前范围暂无计划数据'
          }
        >
          {data.plan.length > 0 && planChart ? (
            <div className="split-panel">
              <div className="split-panel__chart">
                <EChart
                  option={planChart}
                  ariaLabel={`产量与计划，${data.plan.map((row) => `${row.product}完成率${row.completionRate === null ? '无数据' : `${formatNumber(row.completionRate, 1)}%`}`).join('，')}`}
                />
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <caption className="sr-only">产量与计划完成明细</caption>
                  <thead>
                    <tr>
                      <th scope="col">产品</th>
                      <th scope="col">计划量</th>
                      <th scope="col">实际量</th>
                      <th scope="col">完成率</th>
                      <th scope="col">差额</th>
                      <th scope="col">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.plan.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">{row.product}</th>
                        <td>{formatNumber(row.planQty, 1)}</td>
                        <td>{formatNumber(row.actualQty, 1)}</td>
                        <td>{row.completionRate === null ? '—' : `${formatNumber(row.completionRate, 1)}%`}</td>
                        <td className={row.variance < 0 ? 'text-danger' : 'text-success'}>
                          {formatNumber(row.variance, 1)}
                        </td>
                        <td>
                          <StatusBadge status={row.status} compact />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState title="暂无产量与计划数据" description="当前筛选范围内没有计划明细。" action={emptyAction} />
          )}
        </Panel>
        <Panel
          id="production-yield"
          className="production-yield"
          title="收率趋势"
          unit="%"
          subtitle="目标线与上期对比"
          highlighted={highlighted === 'production-yield'}
          summary={`当前综合收率 ${formatNumber(yieldValue, 1)}% · 目标 ${formatNumber(yieldCurrent?.target ?? 65, 1)}%`}
        >
          {yieldChart && yieldCurrent?.points.some((point) => point.value !== null) ? (
            <EChart
              option={yieldChart}
              ariaLabel={`综合收率趋势，当前 ${formatNumber(yieldValue, 1)}%，目标 ${formatNumber(yieldCurrent?.target ?? 65, 1)}%`}
            />
          ) : (
            <EmptyState title="暂无收率数据" description="当前范围没有收率计算所需的原料加工量。" action={emptyAction} />
          )}
        </Panel>
        <Panel
          className="production-batches"
          title="批次进度"
          unit="个"
          subtitle={`${data.batches.length} 个批次`}
          summary="排序：滞后 → 进行中 → 已完成"
          flush
        >
          {data.batches.length > 0 ? (
            <div className="table-wrap table-wrap--flush">
              <table className="data-table data-table--batches">
                <caption className="sr-only">批次进度明细</caption>
                <thead>
                  <tr>
                    <th scope="col">批次号</th>
                    <th scope="col">产品</th>
                    <th scope="col">装置</th>
                    <th scope="col">计划量</th>
                    <th scope="col">完成量</th>
                    <th scope="col">进度</th>
                    <th scope="col">开始时间</th>
                    <th scope="col">预计完成</th>
                    <th scope="col">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {data.batches.map((batch) => (
                    <tr key={batch.id}>
                      <th scope="row" className="mono">
                        {batch.id}
                      </th>
                      <td>{batch.product}</td>
                      <td>{batch.unit}</td>
                      <td>{formatNumber(batch.planQty, 1)}</td>
                      <td>{formatNumber(batch.completedQty, 1)}</td>
                      <td>
                        <div
                          className={`progress progress--${batch.status}`}
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={batch.progress}
                          aria-label={`${batch.id} 进度 ${formatNumber(batch.progress, 1)}%`}
                        >
                          <div className="progress__bar" style={{ width: `${batch.progress}%` }} />
                          <span className="progress__text">{formatNumber(batch.progress, 1)}%</span>
                        </div>
                      </td>
                      <td>{formatShortDateTime(batch.startAt)}</td>
                      <td>{formatShortDateTime(batch.eta)}</td>
                      <td>
                        <StatusBadge
                          status={batch.status === 'delayed' ? 'danger' : 'normal'}
                          label={batch.status === 'delayed' ? '滞后' : batch.status === 'completed' ? '已完成' : '进行中'}
                          compact
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="当前范围暂无批次" description="请调整车间或装置筛选。" action={emptyAction} />
          )}
        </Panel>
      </div>
    </div>
  );
}
