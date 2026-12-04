import { useAppContext } from '../../state/appContext';

export function RefreshButton() {
  const { refresh, isRefreshing, isLoading } = useAppContext();
  const disabled = isRefreshing || isLoading;
  return (
    <button
      type="button"
      className="refresh-button"
      onClick={refresh}
      disabled={disabled}
      aria-busy={isRefreshing}
      title={disabled ? '数据加载中，暂不可刷新' : '刷新当前页面数据'}
    >
      <svg
        className={`refresh-button__icon${isRefreshing ? ' is-spinning' : ''}`}
        viewBox="0 0 20 20"
        width="15"
        height="15"
        aria-hidden="true"
      >
        <path
          d="M16 8a6.5 6.5 0 1 0 .2 4.8M16 3.5V8h-4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>{isRefreshing ? '刷新中' : '刷新'}</span>
    </button>
  );
}
