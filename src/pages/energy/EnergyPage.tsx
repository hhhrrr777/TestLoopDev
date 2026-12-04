import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { EnergyPayload } from '../../data/types';
import { usePageQuery } from '../../state/usePageQuery';
import { useFocusHighlight } from '../../state/useFocusHighlight';
import { useReducedMotion } from '../../state/useReducedMotion';
import { PageHead } from '../../components/layout/PageHead';
import { PageSkeleton } from '../../components/common/PageSkeleton';
import { ErrorState, EmptyState } from '../../components/common/States';
import { KpiCard } from '../../components/common/KpiCard';
import { Panel } from '../../components/common/Panel';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ComparisonText } from '../../components/common/ComparisonText';
import { EChart } from '../../components/charts/EChart';
import { EnergyTrendPanel } from '../../components/charts/EnergyTrendPanel';
import { energyStructureOption, energyWorkshopOption } from '../../components/charts/chartOptions';
import { comparisonValue } from '../../metrics/comparison';
import { formatNumber } from '../../metrics/format';
import { rangeLabelFromMeta } from '../../metrics/time';

const ENERGY_STATUS_LABEL: Record<string, string> = {
  normal: '达标',
  warning: '预警',
  danger: '超标',
  offline: '离线',
  unknown: '未知',
  empty: '无数据',
};

function consumptionPrecision(unit: string): number {
  return unit === 'kWh' || unit === 'Nm³' ? 0 : 1;
}

function unitConsumptionPrecision(unit: string): number {
  return unit === 't/t' ? 3 : 1;
}

export default function EnergyPage() {
  const { data, phase, error, retry } = usePageQuery<EnergyPayload>();
  const [searchParams] = useSearchParams();
  const focus = searchParams.get('focus');
  const reduced = useReducedMotion();
  const highlighted = useFocusHighlight(focus, Boolean(data));
  const [workshopMode, setWorkshopMode] = useState<'total' | 'unit'>('total');

  const structureOption = useMemo(
    () => (data ? energyStructureOption(data.structure, data.totalKgce, !reduced) : null),
    [data, reduced],
  );
  const workshopOption = useMemo(
    () => (data ? energyWorkshopOption(data.workshops, workshopMode, !reduced) : null),
    [data, workshopMode, reduced],
  );

  if (phase === 'error') {
    return (
      <div className="page">
        <PageHead title="能源管理" subtitle="全厂" />
        <ErrorState message={error ?? '数据加载失败，请稍后重试'} onRetry={retry} />
      </div>
    );
  }
  if (!data) {
    return <PageSkeleton kpiCount={5} kind="energy" />;
  }

  const rangeLabel = rangeLabelFromMeta(data.meta);
  const topWorkshop = data.workshops[0];
  const electricityShare = data.structure.find((item) => item.medium === 'electricity')?.share;

  return (
    <div className="page energy-page">
      <PageHead
        title="能源管理"
        eyebrow={rangeLabel}
        subtitle={`全厂 · 水/电/汽/气消耗与单耗 · 折标煤系数 ${data.meta.factorVersion}`}
      />
      <div className="kpi-grid kpi-grid--5">
        {data.kpis.map((kpi) => (
          <KpiCard key={kpi.id} kpi={kpi} showTarget />
        ))}
      </div>
      <div className="energy-main">
        <EnergyTrendPanel
          id="energy-intensity"
          className="energy-trend"
          trends={data.trend}
          range={data.meta.range}
          highlighted={highlighted === 'energy-intensity'}
          subtitle={`折标煤系数 ${data.meta.factorVersion}`}
        />
        <Panel
          className="energy-structure"
          title="能源构成"
          subtitle="折标煤占比"
          summary={
            data.structure.length > 0
              ? `总综合能耗 ${formatNumber(data.totalKgce, 0)} kgce · 电占比 ${formatNumber(electricityShare ?? null, 1)}%`
              : '当前范围暂无能源构成数据'
          }
        >
          {structureOption && data.structure.length > 0 ? (
            <EChart
              option={structureOption}
              ariaLabel={`能源构成，总综合能耗 ${formatNumber(data.totalKgce, 0)} kgce，${data.structure
                .map((item) => `${item.label} ${formatNumber(item.share, 1)}%`)
                .join('，')}`}
            />
          ) : (
            <EmptyState compact title="暂无能源构成数据" />
          )}
        </Panel>
        <Panel
          className="energy-workshop"
          title="车间对比"
          subtitle={workshopMode === 'total' ? '综合能耗总量' : '单位产品综合能耗'}
          summary={
            topWorkshop
              ? `${topWorkshop.workshop}能耗最高：${formatNumber(topWorkshop.totalKgce, 0)} kgce · 单耗 ${formatNumber(
                  topWorkshop.unitConsumption,
                  1,
                )} kgce/t`
              : '当前范围暂无车间对比数据'
          }
          actions={
            <div className="tab-group" role="group" aria-label="车间对比维度切换">
              <button
                type="button"
                className={`tab-button${workshopMode === 'total' ? ' is-active' : ''}`}
                aria-pressed={workshopMode === 'total'}
                onClick={() => setWorkshopMode('total')}
              >
                总量
              </button>
              <button
                type="button"
                className={`tab-button${workshopMode === 'unit' ? ' is-active' : ''}`}
                aria-pressed={workshopMode === 'unit'}
                onClick={() => setWorkshopMode('unit')}
              >
                单耗
              </button>
            </div>
          }
        >
          {workshopOption && data.workshops.length > 0 ? (
            <EChart
              option={workshopOption}
              ariaLabel={`车间能耗对比，${workshopMode === 'total' ? '综合能耗总量' : '单位产品综合能耗'}，${data.workshops
                .map((item) => `${item.workshop} ${formatNumber(workshopMode === 'total' ? item.totalKgce : item.unitConsumption, 1)}`)
                .join('，')}`}
            />
          ) : (
            <EmptyState compact title="暂无车间对比数据" />
          )}
        </Panel>
        <Panel
          className="energy-detail"
          title="能源明细"
          subtitle="4 类介质 · 同比 / 环比"
          summary="消耗量、单耗与目标值来自同一配置；总量与单耗分别标注单位，不混用"
          flush
        >
          {data.media.length > 0 ? (
            <div className="table-wrap table-wrap--flush">
              <table className="data-table data-table--energy">
                <caption className="sr-only">能源介质消耗、单耗与对比</caption>
                <thead>
                  <tr>
                    <th scope="col">介质</th>
                    <th scope="col">消耗量</th>
                    <th scope="col">单位</th>
                    <th scope="col">单耗</th>
                    <th scope="col">目标</th>
                    <th scope="col">同比</th>
                    <th scope="col">环比</th>
                    <th scope="col">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {data.media.map((item) => (
                    <tr key={item.medium}>
                      <th scope="row">{item.label}</th>
                      <td>{formatNumber(item.consumption, consumptionPrecision(item.unit))}</td>
                      <td>{item.unit}</td>
                      <td>
                        {formatNumber(item.unitConsumption, unitConsumptionPrecision(item.unitConsumptionUnit))}{' '}
                        <span className="cell-unit">{item.unitConsumptionUnit}</span>
                      </td>
                      <td>
                        {formatNumber(item.target, unitConsumptionPrecision(item.unitConsumptionUnit))}{' '}
                        <span className="cell-unit">{item.unitConsumptionUnit}</span>
                      </td>
                      <td>
                        <ComparisonText label="同比" value={comparisonValue(item.yoy, '%')} higherIsBetter={false} />
                      </td>
                      <td>
                        <ComparisonText label="环比" value={comparisonValue(item.mom, '%')} higherIsBetter={false} />
                      </td>
                      <td>
                        <StatusBadge status={item.status} label={ENERGY_STATUS_LABEL[item.status]} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="table-note">
                折标煤系数配置 {data.meta.factorVersion} · 阈值配置 {data.meta.thresholdVersion} · 系数为示例配置，非企业结算依据。
              </p>
            </div>
          ) : (
            <EmptyState title="暂无能源明细数据" />
          )}
        </Panel>
      </div>
    </div>
  );
}
