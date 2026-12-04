import type { EChartsCoreOption } from 'echarts/core';
import type { EnergyShare, EnergyWorkshop, HazardSummary, PlanRow, RangeKey, TrendSeries } from '../../data/types';
import { alarmColors, colors, mediaColors, statusColors } from '../../theme/tokens';
import { formatAxisTime, formatDateTime } from '../../metrics/time';
import { formatNumber } from '../../metrics/format';

interface TooltipParam {
  seriesName: string;
  value: number | string | Array<number | string>;
  dataIndex: number;
  axisValueLabel?: string;
  marker?: string;
  name?: string;
}

function toParams(raw: unknown): TooltipParam[] {
  if (Array.isArray(raw)) return raw as TooltipParam[];
  if (raw && typeof raw === 'object') return [raw as TooltipParam];
  return [];
}

function numeric(value: number | string | Array<number | string> | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (Array.isArray(value) && value.length > 0) {
    const parsed = Number(value[value.length - 1]);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

const baseLegend = {
  top: 0,
  right: 0,
  textStyle: { color: colors.textSecondary, fontSize: 11 },
  itemWidth: 12,
  itemHeight: 7,
  itemGap: 10,
};

const baseGrid = { left: 44, right: 16, top: 30, bottom: 26, containLabel: true };

function categoryTimeAxis(points: TrendSeries['points'], range: RangeKey) {
  return {
    type: 'category',
    data: points.map((point) => formatAxisTime(point.time, range)),
    boundaryGap: false,
    axisLabel: { color: colors.textSecondary, fontSize: 11, hideOverlap: true },
    axisLine: { lineStyle: { color: colors.border } },
    axisTick: { show: false },
  };
}

export function productionTrendOption(
  actual: TrendSeries | undefined,
  plan: TrendSeries | undefined,
  range: RangeKey,
  animated: boolean,
): EChartsCoreOption {
  const points = actual?.points ?? [];
  const labels = points.map((point) => formatAxisTime(point.time, range));
  const fullLabels = points.map((point) => formatDateTime(point.time));
  const actualData = points.map((point) => point.value ?? 0);
  const planData = (plan?.points ?? []).map((point) => point.value ?? 0);
  return {
    animation: animated,
    animationDuration: 300,
    grid: baseGrid,
    legend: { ...baseLegend, data: ['实际产量', '计划产量'] },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (raw: unknown) => {
        const list = toParams(raw);
        if (list.length === 0) return '';
        const index = list[0].dataIndex;
        const current = actualData[index] ?? 0;
        const planned = planData[index] ?? 0;
        const rate = planned > 0 ? `${formatNumber((current / planned) * 100, 1)}%` : '—';
        return [
          `<strong>${fullLabels[index] ?? ''}</strong>`,
          `实际产量：${formatNumber(current, 1)} t`,
          `计划产量：${formatNumber(planned, 1)} t`,
          `完成率：${rate}`,
        ].join('<br/>');
      },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLabel: { color: colors.textSecondary, fontSize: 11, hideOverlap: true },
      axisLine: { lineStyle: { color: colors.border } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      name: 't',
      nameTextStyle: { color: colors.textSecondary, fontSize: 11 },
      axisLabel: { color: colors.textSecondary, fontSize: 11 },
      splitLine: { lineStyle: { color: colors.borderSoft, type: 'dashed' } },
    },
    series: [
      {
        name: '实际产量',
        type: 'bar',
        data: actualData,
        barMaxWidth: 18,
        itemStyle: { color: colors.accent, borderRadius: [2, 2, 0, 0] },
      },
      {
        name: '计划产量',
        type: 'line',
        data: planData,
        symbol: 'none',
        lineStyle: { color: colors.warning, width: 2, type: 'dashed' },
        itemStyle: { color: colors.warning },
      },
    ],
  };
}

export function alarmTrendOption(series: TrendSeries[], range: RangeKey, animated: boolean): EChartsCoreOption {
  const points = series[0]?.points ?? [];
  const labels = points.map((point) => formatAxisTime(point.time, range));
  const fullLabels = points.map((point) => formatDateTime(point.time));
  return {
    animation: animated,
    animationDuration: 300,
    grid: { ...baseGrid, top: 30, left: 36 },
    legend: { ...baseLegend, data: series.map((item) => item.name) },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (raw: unknown) => {
        const list = toParams(raw);
        if (list.length === 0) return '';
        const index = list[0].dataIndex;
        const rows = series.map((item) => {
          const value = numeric(item.points[index]?.value ?? 0);
          return `${item.name}：${formatNumber(value, 0)} 条`;
        });
        const total = series.reduce((sum, item) => sum + numeric(item.points[index]?.value ?? 0), 0);
        return [`<strong>${fullLabels[index] ?? ''}</strong>`, ...rows, `合计：${formatNumber(total, 0)} 条`].join('<br/>');
      },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLabel: { color: colors.textSecondary, fontSize: 11, hideOverlap: true },
      axisLine: { lineStyle: { color: colors.border } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      name: '条',
      minInterval: 1,
      nameTextStyle: { color: colors.textSecondary, fontSize: 11 },
      axisLabel: { color: colors.textSecondary, fontSize: 11 },
      splitLine: { lineStyle: { color: colors.borderSoft, type: 'dashed' } },
    },
    series: series.map((item) => ({
      name: item.name,
      type: 'bar',
      stack: 'alarm',
      barMaxWidth: 20,
      data: item.points.map((point) => point.value ?? 0),
      itemStyle: { color: alarmColors[item.level ?? 'info'] },
    })),
  };
}

export function energyTrendOption(
  current: TrendSeries | undefined,
  previous: TrendSeries | undefined,
  target: number,
  color: string,
  range: RangeKey,
  animated: boolean,
): EChartsCoreOption {
  const points = current?.points ?? [];
  const fullLabels = points.map((point) => formatDateTime(point.time));
  const unit = current?.unit ?? '';
  const currentData = points.map((point) => point.value ?? 0);
  const previousData = (previous?.points ?? []).map((point) => point.value ?? 0);
  const precision = unit === 't/t' ? 3 : 1;
  return {
    animation: animated,
    animationDuration: 300,
    grid: { ...baseGrid, left: 50 },
    legend: { ...baseLegend, data: [current?.name ?? '本期', previous?.name ?? '上期'] },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (raw: unknown) => {
        const list = toParams(raw);
        if (list.length === 0) return '';
        const index = list[0].dataIndex;
        return [
          `<strong>${fullLabels[index] ?? ''}</strong>`,
          `${current?.name ?? '本期'}：${formatNumber(currentData[index], precision)} ${unit}`,
          `目标：${formatNumber(target, precision)} ${unit}`,
          `${previous?.name ?? '上期'}：${formatNumber(previousData[index], precision)} ${unit}`,
        ].join('<br/>');
      },
    },
    xAxis: categoryTimeAxis(points, range),
    yAxis: {
      type: 'value',
      name: unit,
      scale: true,
      nameTextStyle: { color: colors.textSecondary, fontSize: 11 },
      axisLabel: { color: colors.textSecondary, fontSize: 11 },
      splitLine: { lineStyle: { color: colors.borderSoft, type: 'dashed' } },
    },
    series: [
      {
        name: current?.name ?? '本期',
        type: 'line',
        data: currentData,
        symbol: 'circle',
        symbolSize: 5,
        lineStyle: { width: 2, color },
        itemStyle: { color },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { type: 'dashed', color: colors.warning, width: 1 },
          label: {
            formatter: `目标 ${formatNumber(target, precision)} ${unit}`,
            color: colors.warning,
            fontSize: 10,
            position: 'insideEndTop',
          },
          data: [{ yAxis: target }],
        },
      },
      {
        name: previous?.name ?? '上期',
        type: 'line',
        data: previousData,
        symbol: 'none',
        lineStyle: { width: 1.5, type: 'dashed', color: colors.textMuted },
        itemStyle: { color: colors.textMuted },
      },
    ],
  };
}

export function yieldTrendOption(
  current: TrendSeries | undefined,
  previous: TrendSeries | undefined,
  range: RangeKey,
  animated: boolean,
): EChartsCoreOption {
  const points = current?.points ?? [];
  const fullLabels = points.map((point) => formatDateTime(point.time));
  const currentData = points.map((point) => point.value ?? null);
  const previousData = (previous?.points ?? []).map((point) => point.value ?? null);
  const target = current?.target ?? 65;
  return {
    animation: animated,
    animationDuration: 300,
    grid: { ...baseGrid, left: 42 },
    legend: { ...baseLegend, data: [current?.name ?? '综合收率', previous?.name ?? '上期收率'] },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (raw: unknown) => {
        const list = toParams(raw);
        if (list.length === 0) return '';
        const index = list[0].dataIndex;
        const value = currentData[index];
        const previousValue = previousData[index];
        return [
          `<strong>${fullLabels[index] ?? ''}</strong>`,
          `综合收率：${value === null ? '—' : `${formatNumber(value, 1)}%`}`,
          `目标：${formatNumber(target, 1)}%`,
          `上期：${previousValue === null ? '—' : `${formatNumber(previousValue, 1)}%`}`,
        ].join('<br/>');
      },
    },
    xAxis: categoryTimeAxis(points, range),
    yAxis: {
      type: 'value',
      name: '%',
      scale: true,
      nameTextStyle: { color: colors.textSecondary, fontSize: 11 },
      axisLabel: { color: colors.textSecondary, fontSize: 11 },
      splitLine: { lineStyle: { color: colors.borderSoft, type: 'dashed' } },
    },
    series: [
      {
        name: current?.name ?? '综合收率',
        type: 'line',
        data: currentData,
        symbol: 'circle',
        symbolSize: 5,
        lineStyle: { width: 2, color: colors.accent },
        itemStyle: { color: colors.accent },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { type: 'dashed', color: colors.warning, width: 1 },
          label: { formatter: `目标 ${formatNumber(target, 1)}%`, color: colors.warning, fontSize: 10 },
          data: [{ yAxis: target }],
        },
      },
      {
        name: previous?.name ?? '上期收率',
        type: 'line',
        data: previousData,
        symbol: 'none',
        lineStyle: { width: 1.5, type: 'dashed', color: colors.textMuted },
        itemStyle: { color: colors.textMuted },
      },
    ],
  };
}

export function planOption(rows: PlanRow[], animated: boolean): EChartsCoreOption {
  const labels = rows.map((row) => row.product);
  const planData = rows.map((row) => row.planQty);
  const actualData = rows.map((row) => row.actualQty);
  const completionData = rows.map((row) => row.completionRate);
  return {
    animation: animated,
    animationDuration: 300,
    grid: { left: 42, right: 44, top: 28, bottom: 20, containLabel: true },
    legend: { ...baseLegend, data: ['计划量', '实际量', '完成率'] },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (raw: unknown) => {
        const list = toParams(raw);
        if (list.length === 0) return '';
        const index = list[0].dataIndex;
        const row = rows[index];
        if (!row) return '';
        return [
          `<strong>${row.product}</strong>`,
          `计划量：${formatNumber(row.planQty, 1)} t`,
          `实际量：${formatNumber(row.actualQty, 1)} t`,
          `完成率：${formatNumber(row.completionRate, 1)}%`,
          `差额：${formatNumber(row.variance, 1)} t`,
        ].join('<br/>');
      },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLabel: { color: colors.textSecondary, fontSize: 11 },
      axisLine: { lineStyle: { color: colors.border } },
      axisTick: { show: false },
    },
    yAxis: [
      {
        type: 'value',
        name: 't',
        nameTextStyle: { color: colors.textSecondary, fontSize: 11 },
        axisLabel: { color: colors.textSecondary, fontSize: 10 },
        splitLine: { lineStyle: { color: colors.borderSoft, type: 'dashed' } },
      },
      {
        type: 'value',
        name: '%',
        min: 0,
        max: 120,
        nameTextStyle: { color: colors.textSecondary, fontSize: 11 },
        axisLabel: { color: colors.textSecondary, fontSize: 10 },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '计划量',
        type: 'bar',
        data: planData,
        barMaxWidth: 16,
        itemStyle: { color: colors.textMuted, borderRadius: [2, 2, 0, 0] },
      },
      {
        name: '实际量',
        type: 'bar',
        data: actualData,
        barMaxWidth: 16,
        itemStyle: { color: colors.accent, borderRadius: [2, 2, 0, 0] },
      },
      {
        name: '完成率',
        type: 'line',
        yAxisIndex: 1,
        data: completionData,
        symbol: 'circle',
        symbolSize: 4,
        lineStyle: { color: colors.warning, width: 1.5 },
        itemStyle: { color: colors.warning },
      },
    ],
  };
}

export function energyStructureOption(
  shares: EnergyShare[],
  totalKgce: number,
  animated: boolean,
): EChartsCoreOption {
  return {
    animation: animated,
    animationDuration: 300,
    title: {
      text: formatNumber(totalKgce, 0),
      subtext: 'kgce 总折标煤',
      left: 'center',
      top: '30%',
      textAlign: 'center',
      textStyle: { color: colors.textPrimary, fontSize: 18, fontWeight: 600 },
      subtextStyle: { color: colors.textSecondary, fontSize: 10 },
    },
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (raw: unknown) => {
        const list = toParams(raw);
        const item = list[0];
        if (!item) return '';
        return `${item.marker ?? ''}${item.seriesName ?? ''}<br/>${formatNumber(numeric(item.value), 1)} kgce`;
      },
    },
    legend: {
      bottom: 0,
      left: 'center',
      orient: 'vertical',
      textStyle: { color: colors.textSecondary, fontSize: 10 },
      itemWidth: 9,
      itemHeight: 6,
      itemGap: 3,
      formatter: (name: string) => {
        const item = shares.find((share) => share.label === name);
        if (!item) return name;
        return `${name}  ${formatNumber(item.share, 1)}%  ${formatNumber(item.valueKgce, 0)} kgce`;
      },
    },
    series: [
      {
        name: '能源构成',
        type: 'pie',
        radius: ['42%', '62%'],
        center: ['50%', '40%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: colors.bgPanel, borderWidth: 2 },
        label: { show: false },
        labelLine: { show: false },
        data: shares.map((item) => ({
          name: item.label,
          value: item.valueKgce,
          itemStyle: { color: mediaColors[item.medium] },
        })),
      },
    ],
  };
}

export function energyWorkshopOption(
  workshops: EnergyWorkshop[],
  mode: 'total' | 'unit',
  animated: boolean,
): EChartsCoreOption {
  const valueOf = (item: EnergyWorkshop) => (mode === 'total' ? item.totalKgce : item.unitConsumption);
  const sorted = [...workshops].sort((a, b) => valueOf(a) - valueOf(b));
  return {
    animation: animated,
    animationDuration: 300,
    grid: { left: 72, right: 56, top: 12, bottom: 18 },
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (raw: unknown) => {
        const item = toParams(raw)[0];
        if (!item) return '';
        const workshop = sorted[item.dataIndex];
        if (!workshop) return '';
        return [
          `<strong>${workshop.workshop}</strong>`,
          `综合能耗总量：${formatNumber(workshop.totalKgce, 0)} kgce`,
          `单位产品能耗：${formatNumber(workshop.unitConsumption, 1)} kgce/t`,
        ].join('<br/>');
      },
    },
    xAxis: {
      type: 'value',
      name: mode === 'total' ? 'kgce' : 'kgce/t',
      nameTextStyle: { color: colors.textSecondary, fontSize: 10 },
      axisLabel: { color: colors.textSecondary, fontSize: 10 },
      splitLine: { lineStyle: { color: colors.borderSoft, type: 'dashed' } },
    },
    yAxis: {
      type: 'category',
      data: sorted.map((item) => item.workshop),
      axisLabel: { color: colors.textSecondary, fontSize: 11 },
      axisLine: { lineStyle: { color: colors.border } },
      axisTick: { show: false },
    },
    series: [
      {
        name: mode === 'total' ? '综合能耗总量' : '单位产品能耗',
        type: 'bar',
        data: sorted.map((item) => ({
          value: roundChartValue(valueOf(item)),
          itemStyle: {
            color:
              mode === 'unit' && item.status
                ? statusColors[item.status]
                : colors.accent,
            borderRadius: [0, 2, 2, 0],
          },
        })),
        barMaxWidth: 18,
        label: {
          show: true,
          position: 'right',
          color: colors.textPrimary,
          fontSize: 10,
          formatter: (raw: unknown) => {
            const params = toParams(raw)[0];
            if (!params) return '';
            const workshop = sorted[params.dataIndex];
            if (!workshop) return '';
            return mode === 'total'
              ? `${formatNumber(workshop.totalKgce, 0)}`
              : `${formatNumber(workshop.unitConsumption, 1)}`;
          },
        },
      },
    ],
  };
}

export function hazardOption(hazards: HazardSummary, animated: boolean): EChartsCoreOption {
  const notDue = Math.max(0, hazards.total - hazards.due);
  const rate = hazards.rate === null ? '—' : `${formatNumber(hazards.rate, 1)}%`;
  return {
    animation: animated,
    animationDuration: 300,
    title: {
      text: rate,
      subtext: '整改率',
      left: 'center',
      top: '34%',
      textAlign: 'center',
      textStyle: { color: colors.textPrimary, fontSize: 18, fontWeight: 600 },
      subtextStyle: { color: colors.textSecondary, fontSize: 10 },
    },
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (raw: unknown) => {
        const item = toParams(raw)[0];
        if (!item) return '';
        return `${item.marker ?? ''}${item.name ?? ''}：${formatNumber(numeric(item.value), 0)} 项`;
      },
    },
    legend: {
      bottom: 0,
      left: 'center',
      textStyle: { color: colors.textSecondary, fontSize: 10 },
      itemWidth: 9,
      itemHeight: 6,
      itemGap: 6,
    },
    series: [
      {
        name: '隐患整改',
        type: 'pie',
        radius: ['48%', '68%'],
        center: ['50%', '42%'],
        itemStyle: { borderColor: colors.bgPanel, borderWidth: 2 },
        label: { show: false },
        labelLine: { show: false },
        data: [
          { name: '已整改', value: hazards.rectified, itemStyle: { color: colors.success } },
          { name: '逾期未整改', value: hazards.overdue, itemStyle: { color: colors.danger } },
          { name: '未到期', value: notDue, itemStyle: { color: colors.border } },
        ],
      },
    ],
  };
}

function roundChartValue(value: number): number {
  return Math.round(value * 10) / 10;
}
