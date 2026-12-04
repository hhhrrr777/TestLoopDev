/**
 * 设计令牌唯一来源：CSS 变量与 ECharts 主题都从这里取值。
 * 不要在组件或 CSS 中另写第二套颜色常量。
 */
export const colors = {
  bgBase: '#0A111F',
  bgPanel: '#101B2D',
  bgElevated: '#16243A',
  border: '#223A5A',
  borderSoft: '#1B2D47',
  textPrimary: '#E8F1FF',
  textSecondary: '#9FB3CC',
  textMuted: '#6F86A3',
  accent: '#22D3EE',
  accentSoft: 'rgba(34, 211, 238, 0.12)',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#F87171',
  info: '#60A5FA',
  white: '#FFFFFF',
} as const;

export const mediaColors = {
  water: '#38BDF8',
  electricity: '#FBBF24',
  steam: '#22D3EE',
  gas: '#A78BFA',
} as const;

export const alarmColors = {
  critical: '#F87171',
  major: '#FB923C',
  minor: '#FBBF24',
  info: '#60A5FA',
} as const;

export const statusColors = {
  normal: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  offline: colors.textMuted,
  unknown: colors.textMuted,
  empty: colors.textMuted,
} as const;

export const fontFamily =
  '-apple-system, BlinkMacSystemFont, "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif';

export const chartPalette = [
  colors.accent,
  mediaColors.water,
  mediaColors.electricity,
  mediaColors.gas,
  colors.success,
  colors.info,
];

export const tokens = {
  colors,
  mediaColors,
  alarmColors,
  statusColors,
  fontFamily,
  chartPalette,
} as const;
