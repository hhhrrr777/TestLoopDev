import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { OverviewPayload } from '../../data/types';
import { useAppContext } from '../../state/appContext';
import { usePageQuery } from '../../state/usePageQuery';
import { useDrillNavigation } from '../../state/useDrillNavigation';
import { useFocusHighlight } from '../../state/useFocusHighlight';
import { useReducedMotion } from '../../state/useReducedMotion';
import { formatNumber } from '../../metrics/format';
import { rangeLabelFromMeta } from '../../metrics/time';
import { PageHead } from '../../components/layout/PageHead';
import { PageSkeleton } from '../../components/common/PageSkeleton';
import { ErrorState, EmptyState } from '../../components/common/States';
import { KpiCard } from '../../components/common/KpiCard';
import { Panel } from '../../components/common/Panel';
import { AlarmList } from '../../components/alarms/AlarmList';
import { EChart } from '../../components/charts/EChart';
import { EnergyTrendPanel } from '../../components/charts/EnergyTrendPanel';
import { alarmTrendOption, productionTrendOption } from '../../components/charts/chartOptions';

export default function OverviewPage() {
  const { data, phase, error, retry } = usePageQuery<OverviewPayload>();
  const { openAlarm } = useAppContext();
  const [searchParams] = useSearchParams();
  const focus = searchParams.get('focus');
  const navigateDrill = useDrillNavigation();
  const reduced = useReducedMotion();
  const highlighted = useFocusHighlight(focus, Boolean(data));

  const actual = data?.trends.find((series) => series.id === 'prod-actual');
  const plan = data?.trends.find((series) => series.id === 'prod-plan');
  const alarmSeries = useMemo(
    () => (data?.trends ?? []).filter((series) => series.groupId === 'alarm'),
    [data],
  );
  const productionOption = useMemo(
    () => (data ? productionTrendOption(actual, plan, data.meta.range, !reduced) : null),
    [data, actual, plan, reduced],
  );
  const alarmOption = useMemo(
    () => (data ? alarmTrendOption(alarmSeries, data.meta.range, !reduced) : null),
    [data, alarmSeries, reduced],
  );

  if (phase === 'error') {
    return (
      <div className="page">
        <PageHead title="生产运营总览" subtitle="全厂" />
        <ErrorState message={error ?? '数据加载失败，请稍后重试'} onRetry={retry} />
      </div>
    );
  }

  if (!data) {
    return <PageSkeleton kpiCount={8} kind="overview" />;
  }

  const rangeLabel = rangeLabelFromMeta(data.meta);
  const outputKpi = data.kpis.find((kpi) => kpi.id === 'overview-output');
  const completionKpi = data.kpis.find((kpi) => kpi.id === 'overview-completion');
  const alarmTotalOccurrences = alarmSeries.reduce(
    (total, series) => total + series.points.reduce((sum, point) => sum + (point.value ?? 0), 0),
    0,
  );
  const planTotal = plan?.points.reduce((total, point) => total + (point.value ?? 0), 0) ?? null;
  const productionSummary =
    outputKpi && completionKpi
      ? `本期实际 ${formatNumber(outputKpi.value, 1)} t · 计划 ${formatNumber(planTotal, 1)} t · 完成率 ${formatNumber(
          completionKpi.value,
          1,
        )}%`
      : '暂无产量数据';

  return (
    <div className="page overview-page">
      <PageHead title="生产运营总览" subtitle={`全厂 · ${rangeLabel}`} eyebrow="经营例会 / 调度大屏" />
      <div className="kpi-grid kpi-grid--8">
        {data.kpis.map((kpi) => (
          <KpiCard
            key={kpi.id}
            kpi={kpi}
            onClick={kpi.drillTo ? () => navigateDrill(kpi.drillTo!.path, kpi.drillTo!.focus) : undefined}
          />
        ))}
      </div>
      <div className="overview-main">
        <Panel
          className="overview-production"
          title="产量与计划"
          unit="t"
          subtitle="实际 / 计划"
          summary={productionSummary}
        >
          {productionOption ? (
            <EChart
              option={productionOption}
              ariaLabel={`产量与计划趋势，${productionSummary}，时间范围 ${rangeLabel}`}
            />
          ) : (
            <EmptyState compact />
          )}
        </Panel>
        <EnergyTrendPanel
          className="overview-energy"
          trends={data.trends}
          range={data.meta.range}
          highlighted={highlighted === 'energy-intensity'}
          subtitle="折标煤口径"
        />
        <Panel
          className="overview-alarm-trend"
          title="安全报警趋势"
          unit="条"
          subtitle="按发生数统计"
          summary={`统计期发生 ${formatNumber(alarmTotalOccurrences, 0)} 条 · 当前未恢复 ${data.alarms.total} 条`}
        >
          {alarmOption && alarmSeries.some((series) => series.points.length > 0) ? (
            <EChart option={alarmOption} ariaLabel={`安全报警趋势，统计期发生 ${alarmTotalOccurrences} 条，当前未恢复 ${data.alarms.total} 条`} />
          ) : (
            <EmptyState compact title="暂无报警趋势" description="当前范围没有报警发生记录。" />
          )}
        </Panel>
        <Panel
          className="overview-alarms"
          title="实时告警"
          subtitle={`当前未恢复 ${data.alarms.total} 条`}
          actions={
            <button
              type="button"
              className="link-button"
              onClick={() => navigateDrill('/safety', 'safety-alarms')}
            >
              查看全部
            </button>
          }
          flush
        >
          <div className="alarm-panel-body">
            {data.alarms.total > 20 ? (
              <p className="panel__summary panel__summary--padded">
                共 {data.alarms.total} 条，展示前 20 条
              </p>
            ) : (
              <p className="panel__summary panel__summary--padded">
                按等级从高到低、同级按发生时间倒序
              </p>
            )}
            <AlarmList alarms={data.alarms.items} onSelect={openAlarm} />
          </div>
        </Panel>
      </div>
    </div>
  );
}
