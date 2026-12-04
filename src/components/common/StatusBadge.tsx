import type { AlarmLevel, Status } from '../../data/types';
import { ALARM_LEVEL_TEXT, STATUS_ICON, STATUS_TEXT } from '../../metrics/status';

interface StatusBadgeProps {
  status: Status;
  label?: string;
  compact?: boolean;
}

export function StatusBadge({ status, label, compact }: StatusBadgeProps) {
  const text = label ?? STATUS_TEXT[status];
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

export function AlarmLevelBadge({ level }: { level: AlarmLevel }) {
  return (
    <span className={`alarm-level alarm-level--${level}`}>
      <span className="alarm-level__dot" aria-hidden="true" />
      {ALARM_LEVEL_TEXT[level]}
    </span>
  );
}
