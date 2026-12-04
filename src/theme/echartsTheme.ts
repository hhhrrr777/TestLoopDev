import { alarmColors, chartPalette, colors, fontFamily, mediaColors } from './tokens';

/** ECharts 深色主题：背景透明，轴线/图例/Tooltip 与页面令牌一致。 */
export const echartsTheme = {
  color: chartPalette,
  backgroundColor: 'transparent',
  textStyle: {
    color: colors.textPrimary,
    fontFamily,
    fontSize: 12,
  },
  title: {
    textStyle: { color: colors.textPrimary, fontSize: 14, fontWeight: 600 },
    subtextStyle: { color: colors.textSecondary, fontSize: 12 },
  },
  legend: {
    textStyle: { color: colors.textSecondary, fontSize: 12 },
    itemWidth: 14,
    itemHeight: 8,
    itemGap: 12,
    icon: 'roundRect',
  },
  tooltip: {
    backgroundColor: colors.bgElevated,
    borderColor: colors.border,
    borderWidth: 1,
    textStyle: { color: colors.textPrimary, fontSize: 12 },
    axisPointer: {
      lineStyle: { color: colors.border },
      crossStyle: { color: colors.border },
      shadowStyle: { color: 'rgba(34, 211, 238, 0.06)' },
    },
    extraCssText: 'box-shadow: 0 8px 24px rgba(0,0,0,.35); border-radius: 4px;',
  },
  categoryAxis: {
    axisLine: { lineStyle: { color: colors.border } },
    axisTick: { show: false },
    axisLabel: { color: colors.textSecondary, fontSize: 12 },
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: colors.textSecondary, fontSize: 12 },
    splitLine: { lineStyle: { color: colors.borderSoft, type: 'dashed' } },
  },
  line: {
    symbol: 'circle',
    symbolSize: 5,
    lineStyle: { width: 2 },
    smooth: false,
  },
  bar: {
    barMaxWidth: 18,
    itemStyle: { borderRadius: [2, 2, 0, 0] },
  },
  pie: {
    itemStyle: { borderColor: colors.bgPanel, borderWidth: 2 },
    label: { color: colors.textPrimary, fontSize: 12 },
  },
  mediaColors,
  alarmColors,
};

export type EChartsTheme = typeof echartsTheme;
