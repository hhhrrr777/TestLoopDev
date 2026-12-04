import type { TrendPoint } from '../../data/types';

interface SparklineProps {
  points: TrendPoint[];
  color: string;
  label: string;
}

/** 轻量 SVG 迷你趋势图，避免为每个小卡片创建 ECharts 实例。 */
export function Sparkline({ points, color, label }: SparklineProps) {
  const values = points.map((point) => point.value).filter((value): value is number => typeof value === 'number');
  if (values.length < 2) {
    return (
      <span className="sparkline sparkline--empty" aria-label={`${label}暂无趋势数据`}>
        —
      </span>
    );
  }
  const width = 100;
  const height = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  const coords = values.map((value, index) => {
    const x = index * step;
    const y = height - 3 - ((value - min) / span) * (height - 6);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const last = values[values.length - 1];
  const lastY = height - 3 - ((last - min) / span) * (height - 6);
  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`${label}趋势，最新 ${last}`}
    >
      <polyline points={coords.join(' ')} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      <circle cx={width} cy={lastY.toFixed(2)} r="2" fill={color} />
    </svg>
  );
}
