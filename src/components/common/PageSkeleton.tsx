interface PageSkeletonProps {
  kpiCount?: number;
  kind?: 'overview' | 'production' | 'safety' | 'energy';
}

export function PageSkeleton({ kpiCount = 8, kind = 'overview' }: PageSkeletonProps) {
  return (
    <div className={`page skeleton-page skeleton-page--${kind}`} aria-busy="true" aria-label="页面加载中">
      <div className="page-head">
        <div className="skeleton skeleton--title" />
        <div className="skeleton skeleton--subtitle" />
      </div>
      <div className={`kpi-grid kpi-grid--${kpiCount}`}>
        {Array.from({ length: kpiCount }, (_, index) => (
          <div className="skeleton skeleton--kpi" key={index} />
        ))}
      </div>
      <div className="skeleton-main">
        <div className="skeleton skeleton--panel" />
        <div className="skeleton skeleton--panel" />
        <div className="skeleton skeleton--panel" />
        <div className="skeleton skeleton--panel" />
      </div>
    </div>
  );
}
