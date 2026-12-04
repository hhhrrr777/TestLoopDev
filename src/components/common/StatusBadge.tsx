import type { Status } from '../../data/types';
import { STATUS_ICON } from '../../metrics/status';

const STATUS_LABEL: Record<Status, string> = {
  normal: '达标',
  warning: '预警',
  danger: '报警',
  offline: '离线',
  unknown: '未知',
  empty: '无数据',
};

interface StatusBadgeProps {
  status: Status;
  label?: string;
  compact?: boolean;
}

export function StatusBadge({ status, label, compact }: StatusBadgeProps) {
  const text = label ?? STATUS_LABEL[status];
  return (
    <span
      className={`status-badge status-badge--${status}${compact ? ' status-badge--compact' : ''}`}
      title={`状态：${text}`}
    >
      <span className="status-badge__icon" aria-hidden="true">
        {STATUS_ICON[status]}
      </span>
      <span>{text}</span>
    </span>
  );
}

const LEVEL_LABEL = {
  critical: '紧急',
  major: '重要',
  minor: '一般',
  info: '提示',
} as const;

export function AlarmLevelBadge({ level }: { level: keyof typeof LEVEL_LABEL }) {
  return (
    <span className={`alarm-level alarm-level--${level}`}>
      <span className="alarm-level__dot" aria-hidden="true" />
      {LEVEL_LABEL[level]}
    </span>
  );
}
