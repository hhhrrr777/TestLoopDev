import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { AlarmLevel, Emission, SafetyPayload } from '../../data/types';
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
import { AlarmList } from '../../components/alarms/AlarmList';
import { EChart } from '../../components/charts/EChart';
import { alarmTrendOption, hazardOption } from '../../components/charts/chartOptions';
import { formatNumber } from '../../metrics/format';
import { formatShortDateTime, rangeLabelFromMeta } from '../../metrics/time';
import { statusColors } from '../../theme/tokens';

const LEVEL_FILTERS: Array<{ key: 'all' | AlarmLevel; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'critical', label: '紧急' },
  { key: 'major', label: '重要' },
  { key: 'minor', label: '一般' },
  { key: 'info', label: '提示' },
];

const MAJOR_STATUS_LABEL: Record<string, string> = {
  normal: '在线',
  warning: '部分离线',
  danger: '离线',
  offline: '离线',
  unknown: '未知',
  empty: '无数据',
};

const PERMIT_STATUS_LABEL: Record<string, string> = {
  pending: '待审批',
  working: '作业中',
  acceptance: '待验收',
  expired: '过期未关闭',
};

function permitStatus(expiresInMinutes: number): 'normal' | 'warning' | 'danger' {
  if (expiresInMinutes <= 0) return 'danger';
  if (expiresInMinutes <= 120) return 'warning';
  return 'normal';
}

function permitRemaining(expiresInMinutes: number): string {
  if (expiresInMinutes <= 0) return `已过期 ${Math.abs(expiresInMinutes)} 分钟`;
  if (expiresInMinutes >= 60) {
    const hours = Math.floor(expiresInMinutes / 60);
    const minutes = expiresInMinutes % 60;
    return `${hours} 小时${minutes > 0 ? ` ${minutes} 分` : ''}`;
  }
  return `${expiresInMinutes} 分钟`;
}

function EmissionCard({ emission }: { emission: Emission }) {
  const statusLabel = emission.status === 'danger' ? '超标' : emission.status === 'warning' ? '预警' : '达标';
  return (
    <article className={`emission-card emission-card--${emission.status}`} aria-label={`${emission.label} 当前 ${emission.value} ${emission.unit}，限值 ${emission.limit}，${statusLabel}`}>
      <div className="emission-card__top">
        <span className="emission-card__name">{emission.label}</span>
        <StatusBadge status={emission.status} label={statusLabel} compact />
      </div>
      <div className="emission-card__value">
        {formatNumber(emission.value, 2)}
        <span className="emission-card__unit">{emission.unit}</span>
      </div>
      <div className="emission-card__meta">
        <span>限值 {formatNumber(emission.limit, 2)}</span>
        <span className={emission.exceedCount > 0 ? 'text-danger' : ''}>超标 {emission.exceedCount} 次</span>
      </div>
      <Sparkline points={emission.trend} color={statusColors[emission.status]} label={emission.label} />
    </article>
  );
}

export default function SafetyPage() {
  const { data, phase, error, retry } = usePageQuery<SafetyPayload>();
  const { openAlarm } = useAppContext();
  const [searchParams] = useSearchParams();
  const focus = searchParams.get('focus');
  const reduced = useReducedMotion();
  const highlighted = useFocusHighlight(focus, Boolean(data));
  const [levelFilter, setLevelFilter] = useState<'all' | AlarmLevel>('all');

  const alarmTrendOptionValue = useMemo(
    () => (data ? alarmTrendOption(data.alarmTrend, data.meta.range, !reduced) : null),
    [data, reduced],
  );
  const hazardChartOption = useMemo(
    () => (data && data.hazards.due > 0 ? hazardOption(data.hazards, !reduced) : null),
    [data, reduced],
  );

  if (phase === 'error') {
    return (
      <div className="page">
        <PageHead title="安全环保" subtitle="全厂" />
        <ErrorState message={error ?? '数据加载失败，请稍后重试'} onRetry={retry} />
      </div>
    );
  }
  if (!data) {
    return <PageSkeleton kpiCount={6} kind="safety" />;
  }

  const rangeLabel = rangeLabelFromMeta(data.meta);
  const filteredAlarms =
    levelFilter === 'all' ? data.alarms.items : data.alarms.items.filter((alarm) => alarm.level === levelFilter);
  const alarmTotalOccurrences = data.alarmTrend.reduce(
    (total, series) => total + series.points.reduce((sum, point) => sum + (point.value ?? 0), 0),
    0,
  );
  const onlineHazards = data.majorHazards.filter((hazard) => hazard.status === 'normal').length;
  const expiredPermits = data.permits.filter((permit) => permit.expiresInMinutes <= 0).length;

  return (
    <div className="page safety-page">
      <PageHead title="安全环保" eyebrow={rangeLabel} subtitle="全厂 · 实时报警、隐患、作业票、重大危险源与排放监测" />
      <div className="kpi-grid kpi-grid--6">
        {data.kpis.map((kpi) => (
          <KpiCard key={kpi.id} kpi={kpi} statusLabel={kpi.id === 'safety-major' ? (kpi.status === 'normal' ? '全部在线' : kpi.status === 'warning' ? '部分离线' : '离线') : undefined} />
        ))}
      </div>
      <div className="safety-main">
        <Panel
          className="safety-alarm-trend"
          title="实时报警趋势"
          unit="条"
          subtitle="统计期发生数（非当前未恢复数）"
          summary={`统计期发生 ${formatNumber(alarmTotalOccurrences, 0)} 条 · 当前未恢复 ${data.alarms.total} 条`}
        >
          {alarmTrendOptionValue && data.alarmTrend.some((series) => series.points.length > 0) ? (
            <EChart option={alarmTrendOptionValue} ariaLabel={`实时报警趋势，统计期发生 ${alarmTotalOccurrences} 条，当前未恢复 ${data.alarms.total} 条`} />
          ) : (
            <EmptyState compact title="暂无报警趋势" />
          )}
        </Panel>
        <Panel
          id="safety-alarms"
          className="safety-alarm-list"
          title="实时报警"
          subtitle={`筛选结果 ${filteredAlarms.length} / 全部 ${data.alarms.total}`}
          highlighted={highlighted === 'safety-alarms'}
          actions={
            <div className="tab-group" role="group" aria-label="按等级筛选报警">
              {LEVEL_FILTERS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`tab-button${levelFilter === item.key ? ' is-active' : ''}`}
                  aria-pressed={levelFilter === item.key}
                  onClick={() => setLevelFilter(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          }
          flush
        >
          <div className="alarm-panel-body">
            {filteredAlarms.length === 0 ? (
              <EmptyState compact title="当前筛选无活动告警" description="KPI 仍展示全量未恢复告警数。" />
            ) : (
              <AlarmList alarms={filteredAlarms} onSelect={openAlarm} />
            )}
          </div>
        </Panel>
        <Panel
          id="safety-hazards"
          className="safety-hazards"
          title="隐患整改"
          unit="%"
          highlighted={highlighted === 'safety-hazards'}
          summary={
            data.hazards.rate === null
              ? '本期无到期隐患'
              : `整改率 ${formatNumber(data.hazards.rate, 1)}% · 逾期 ${data.hazards.overdue} 项`
          }
          bodyClassName="hazard-body"
        >
          {data.hazards.due > 0 && hazardChartOption ? (
            <div className="hazard-chart">
              <EChart
                option={hazardChartOption}
                ariaLabel={`隐患整改率 ${formatNumber(data.hazards.rate, 1)}%，到期 ${data.hazards.due} 项，已整改 ${data.hazards.rectified} 项，逾期 ${data.hazards.overdue} 项`}
              />
            </div>
          ) : (
            <EmptyState compact title="本期无到期隐患" description="整改率暂不可计算，显示为 —。" />
          )}
          <div className="stat-grid">
            <div className="stat">
              <span className="stat__label">隐患总数</span>
              <span className="stat__value">{data.hazards.total}</span>
            </div>
            <div className="stat">
              <span className="stat__label">到期应整改</span>
              <span className="stat__value">{data.hazards.due}</span>
            </div>
            <div className="stat">
              <span className="stat__label">已整改</span>
              <span className="stat__value text-success">{data.hazards.rectified}</span>
            </div>
            <div className="stat">
              <span className="stat__label">逾期未整改</span>
              <span className="stat__value text-danger">{data.hazards.overdue}</span>
            </div>
          </div>
          {data.hazards.byWorkshop.length > 0 ? (
            <ul className="workshop-list">
              {data.hazards.byWorkshop.map((row) => (
                <li key={row.workshop} className="workshop-list__row">
                  <span>{row.workshop}</span>
                  <span className="workshop-list__meta">
                    {row.rectified}/{row.due} · {row.rate === null ? '—' : `${formatNumber(row.rate, 1)}%`}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>
        <Panel
          className="safety-major"
          title="重大危险源"
          unit="座"
          subtitle={`在线 ${onlineHazards}/${data.majorHazards.length}`}
          summary="最后心跳超过 5 分钟标记未知/离线；离线点位不参与实时均值"
          bodyClassName="major-hazard-body"
        >
          {data.majorHazards.length === 0 ? (
            <EmptyState compact title="暂无重大危险源数据" />
          ) : (
            <ul className="major-hazard-list">
              {data.majorHazards.map((hazard) => (
                <li key={hazard.id} className={`major-hazard major-hazard--${hazard.status}`}>
                  <div className="major-hazard__top">
                    <span className="major-hazard__name">{hazard.name}</span>
                    <span className="pill pill--level">{hazard.level}级</span>
                    <StatusBadge status={hazard.status} label={MAJOR_STATUS_LABEL[hazard.status]} compact />
                  </div>
                  <div className="major-hazard__meta">
                    <span>
                      在线点位 <strong>{hazard.onlinePoints}/{hazard.totalPoints}</strong>
                    </span>
                    <span>最后心跳 {formatShortDateTime(hazard.lastHeartbeat)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          className="safety-emission"
          title="废水 / 废气在线监测"
          subtitle="CEMS · 小时均值"
          summary={`统计期超标：废水 ${data.exceedSummary.wastewater} 次 · 废气 ${data.exceedSummary.wasteGas} 次（同一小时多因子只计 1 次）`}
          bodyClassName="emission-body"
        >
          {data.emissions.length === 0 ? (
            <EmptyState compact title="暂无在线监测数据" />
          ) : (
            <div className="emission-grid">
              {data.emissions.map((emission) => (
                <EmissionCard key={emission.pollutant} emission={emission} />
              ))}
            </div>
          )}
        </Panel>
        <Panel
          className="safety-permits"
          title="作业票在办"
          unit="张"
          subtitle={`${data.permits.length} 张 · 过期未关闭 ${expiredPermits} 张`}
          summary="待审批 + 作业中 + 待验收；剩余不足 2 小时预警，过期未关闭红色标识"
          flush
        >
          {data.permits.length === 0 ? (
            <EmptyState compact title="暂无在办作业票" />
          ) : (
            <div className="table-wrap table-wrap--flush">
              <table className="data-table data-table--permits">
                <caption className="sr-only">在办作业票明细</caption>
                <thead>
                  <tr>
                    <th scope="col">票号</th>
                    <th scope="col">作业类型</th>
                    <th scope="col">区域</th>
                    <th scope="col">负责人 / 承包商</th>
                    <th scope="col">有效期至</th>
                    <th scope="col">剩余时间</th>
                    <th scope="col">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {data.permits.map((permit) => {
                    const status = permitStatus(permit.expiresInMinutes);
                    return (
                      <tr key={permit.id}>
                        <th scope="row" className="mono">
                          {permit.id}
                        </th>
                        <td>{permit.type}</td>
                        <td>{permit.area}</td>
                        <td>{permit.owner}</td>
                        <td>{formatShortDateTime(permit.validTo)}</td>
                        <td className={status === 'danger' ? 'text-danger' : status === 'warning' ? 'text-warning' : ''}>
                          {permitRemaining(permit.expiresInMinutes)}
                        </td>
                        <td>
                          <StatusBadge status={status} label={PERMIT_STATUS_LABEL[permit.status]} compact />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
