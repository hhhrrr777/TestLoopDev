import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { useAppContext } from '../../state/appContext';
import { AlarmDrawer } from '../alarms/AlarmDrawer';
import { NAV_ITEMS } from '../../config/navigation';

export function AppShell() {
  const {
    meta,
    selectedAlarm,
    closeAlarm,
    refreshError,
    refresh,
    liveMessage,
    pathname,
  } = useAppContext();
  const location = useLocation();
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const item = NAV_ITEMS.find((entry) => entry.path === pathname);
    document.title = `${item?.title ?? '驾驶舱'} · 化工生产运营驾驶舱`;
  }, [pathname]);

  useEffect(() => {
    const heading = mainRef.current?.querySelector('h1');
    if (heading instanceof HTMLElement) heading.focus({ preventScroll: true });
  }, [location.pathname]);

  const skipToMain = () => {
    const main = mainRef.current;
    if (!main) return;
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start' });
  };

  return (
    <div className="app-shell">
      <button type="button" className="skip-link" onClick={skipToMain}>
        跳到主内容
      </button>
      <div className="viewport-hint" role="note">建议使用 1920×1080 全屏展示，以获得最佳驾驶舱布局。</div>
      <Header />
      {refreshError ? (
        <div className="refresh-toast" role="alert">
          <span className="refresh-toast__icon" aria-hidden="true">
            ⚠
          </span>
          <span>{refreshError}</span>
          <button type="button" className="btn btn--small" onClick={refresh}>
            重试
          </button>
        </div>
      ) : null}
      <main id="main-content" className="app-main" ref={mainRef} tabIndex={-1}>
        <Outlet />
      </main>
      {selectedAlarm ? <AlarmDrawer alarm={selectedAlarm} meta={meta} onClose={closeAlarm} /> : null}
      <div className="sr-only" role="status" aria-live="polite">
        {liveMessage}
      </div>
    </div>
  );
}
