import { NavTabs } from './NavTabs';
import { RangeSwitch } from './RangeSwitch';
import { RefreshButton } from './RefreshButton';
import { SimulationBadge, UpdateTime } from './UpdateTime';

export function Header() {
  return (
    <header className="app-header">
      <div className="brand">
        <span className="brand__mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="30" height="30">
            <path
              d="M16 2.8 27.4 9.4v13.2L16 29.2 4.6 22.6V9.4L16 2.8Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <path d="M11 20.8V12l5 5 5-5v8.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
        </span>
        <div className="brand__text">
          <span className="brand__title">化工生产运营驾驶舱</span>
          <span className="brand__subtitle">示例化工厂 · 厂级管理层</span>
        </div>
      </div>
      <NavTabs />
      <div className="header-controls">
        <RangeSwitch />
        <RefreshButton />
        <UpdateTime />
        <SimulationBadge />
      </div>
    </header>
  );
}
