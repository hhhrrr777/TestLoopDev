import type { Alarm } from '../../data/types';
import { ALARM_LEVEL_TEXT } from '../../metrics/status';
import { formatClock } from '../../metrics/time';
import { AlarmLevelBadge } from '../common/StatusBadge';
import { EmptyState } from '../common/States';

interface AlarmListProps {
  alarms: Alarm[];
  onSelect: (alarm: Alarm) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function AlarmList({
  alarms,
  onSelect,
  emptyTitle = '当前无活动告警',
  emptyDescription = '全部告警均已恢复，系统运行正常。',
}: AlarmListProps) {
  if (alarms.length === 0) {
    return <EmptyState compact title={emptyTitle} description={emptyDescription} />;
  }
  return (
    <ul className="alarm-list">
      {alarms.map((alarm) => (
        <li key={alarm.id} className="alarm-list__item">
          <button
            type="button"
            className="alarm-row"
            onClick={() => onSelect(alarm)}
            aria-label={`${ALARM_LEVEL_TEXT[alarm.level]}等级告警：${alarm.title}，${alarm.area}，发生于 ${formatClock(
              alarm.occurredAt,
            )}，状态未恢复，查看详情`}
          >
            <AlarmLevelBadge level={alarm.level} />
            <span className="alarm-row__time">{formatClock(alarm.occurredAt)}</span>
            <span className="alarm-row__main">
              <span className="alarm-row__title">{alarm.title}</span>
              <span className="alarm-row__area">{alarm.area}</span>
            </span>
            <span className="alarm-row__status">未恢复</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
