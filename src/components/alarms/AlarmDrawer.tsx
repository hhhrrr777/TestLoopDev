import { useEffect, useRef } from 'react';
import type { Alarm, DataMeta } from '../../data/types';
import { formatClock, formatDateTime, parseBusinessIso } from '../../metrics/time';
import { AlarmLevelBadge } from '../common/StatusBadge';

interface AlarmDrawerProps {
  alarm: Alarm;
  meta: DataMeta | null;
  onClose: () => void;
}

export function AlarmDrawer({ alarm, meta, onClose }: AlarmDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    closeButtonRef.current?.focus();
    const onCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      if (dialog.open) dialog.close();
      const trigger = triggerRef.current;
      // 遮罩点击会先触发卸载清理，浏览器随后又会把焦点移到 body；
      // 延后一帧恢复触发元素，确保 Esc / 关闭按钮 / 遮罩三种路径一致。
      if (trigger) {
        window.setTimeout(() => {
          if (trigger.isConnected) trigger.focus();
        }, 0);
      }
    };
  }, [onClose]);

  const generatedAt = meta ? parseBusinessIso(meta.generatedAt) : Date.now();
  const occurredAt = parseBusinessIso(alarm.occurredAt);
  const duration = Number.isFinite(generatedAt) && Number.isFinite(occurredAt)
    ? Math.max(0, Math.round((generatedAt - occurredAt) / 60000))
    : null;

  return (
    <dialog
      ref={dialogRef}
      className="alarm-drawer"
      aria-modal="true"
      aria-labelledby="alarm-drawer-title"
      onMouseDown={(event) => {
        if (event.target !== dialogRef.current) return;
        // 阻止 backdrop 的默认焦点转移，避免覆盖关闭后的焦点恢复。
        event.preventDefault();
        onClose();
      }}
    >
      <div className="alarm-drawer__inner">
        <header className="alarm-drawer__head">
          <div>
            <p className="alarm-drawer__eyebrow">告警详情</p>
            <h2 id="alarm-drawer-title" className="alarm-drawer__title">
              {alarm.title}
            </h2>
          </div>
          <button
            type="button"
            ref={closeButtonRef}
            className="icon-button"
            onClick={onClose}
            aria-label="关闭告警详情"
          >
            ✕
          </button>
        </header>
        <div className="alarm-drawer__body">
          <div className="alarm-drawer__badges">
            <AlarmLevelBadge level={alarm.level} />
            <span className="pill pill--danger">未恢复</span>
            <span className="pill">{alarm.source}</span>
          </div>
          <dl className="detail-list">
            <div>
              <dt>告警 ID</dt>
              <dd>{alarm.id}</dd>
            </div>
            <div>
              <dt>发生时间</dt>
              <dd>{formatDateTime(alarm.occurredAt)}</dd>
            </div>
            <div>
              <dt>区域 / 装置</dt>
              <dd>{alarm.area}</dd>
            </div>
            <div>
              <dt>来源系统</dt>
              <dd>{alarm.source}</dd>
            </div>
            <div>
              <dt>当前状态</dt>
              <dd>未恢复</dd>
            </div>
            <div>
              <dt>持续时间</dt>
              <dd>{duration === null ? '—' : `${duration} 分钟`}</dd>
            </div>
            {alarm.metric && (
              <div>
                <dt>监测值 / 阈值</dt>
                <dd>
                  {alarm.metric.value} {alarm.metric.unit}
                  {alarm.metric.limit !== undefined && alarm.metric.limit !== null
                    ? ` / 限值 ${alarm.metric.limit} ${alarm.metric.unit}`
                    : ''}
                </dd>
              </div>
            )}
            <div>
              <dt>最近快照</dt>
              <dd>{meta ? formatDateTime(meta.generatedAt) : '—'}</dd>
            </div>
          </dl>
          <section className="drawer-section" aria-labelledby="alarm-description-title">
            <h3 id="alarm-description-title">告警描述</h3>
            <p>{alarm.description}</p>
          </section>
          <section className="drawer-section" aria-labelledby="alarm-suggestion-title">
            <h3 id="alarm-suggestion-title">建议处置</h3>
            <p>{alarm.suggestion}</p>
          </section>
          <p className="drawer-note">
            首版仅提供只读详情，不包含确认、关闭、派单等写操作。当前快照时间 {formatClock(meta?.generatedAt)}。
          </p>
        </div>
      </div>
    </dialog>
  );
}
