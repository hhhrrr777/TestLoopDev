import { alarmColors, colors, mediaColors, statusColors } from './tokens';

/** 启动时把设计令牌写入 CSS 变量，CSS 只消费 var(...)。 */
export function applyThemeTokens(): void {
  const root = document.documentElement;
  const vars: Record<string, string> = {
    '--bg-base': colors.bgBase,
    '--bg-panel': colors.bgPanel,
    '--bg-elevated': colors.bgElevated,
    '--border': colors.border,
    '--border-soft': colors.borderSoft,
    '--text-primary': colors.textPrimary,
    '--text-secondary': colors.textSecondary,
    '--text-muted': colors.textMuted,
    '--accent': colors.accent,
    '--success': colors.success,
    '--warning': colors.warning,
    '--danger': colors.danger,
    '--info': colors.info,
    '--media-water': mediaColors.water,
    '--media-electricity': mediaColors.electricity,
    '--media-steam': mediaColors.steam,
    '--media-gas': mediaColors.gas,
    '--alarm-critical': alarmColors.critical,
    '--alarm-major': alarmColors.major,
    '--alarm-minor': alarmColors.minor,
    '--alarm-info': alarmColors.info,
    '--status-normal': statusColors.normal,
    '--status-warning': statusColors.warning,
    '--status-danger': statusColors.danger,
    '--status-offline': statusColors.offline,
  };
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}
