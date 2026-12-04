import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import {
  GraphicComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';
import { echartsTheme } from '../../theme/echartsTheme';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  GraphicComponent,
  TitleComponent,
  CanvasRenderer,
]);

echarts.registerTheme('chem-dark', echartsTheme as object);

interface EChartProps {
  option: EChartsCoreOption;
  ariaLabel: string;
  className?: string;
}

export function EChart({ option, ariaLabel, className }: EChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ReturnType<typeof echarts.init> | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const chart = echarts.init(element, 'chem-dark', { renderer: 'canvas' });
    chartRef.current = chart;
    let resizeTimer: number | undefined;
    const observer = new ResizeObserver(() => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (chartRef.current && !chartRef.current.isDisposed()) chartRef.current.resize();
      }, 100);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (resizeTimer) window.clearTimeout(resizeTimer);
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || chart.isDisposed()) return;
    chart.setOption(option, { notMerge: true, lazyUpdate: false });
    chart.getZr().dom
      ?.querySelectorAll('canvas')
      .forEach((canvas) => canvas.setAttribute('aria-hidden', 'true'));
  }, [option]);

  return <div ref={containerRef} className={`chart${className ? ` ${className}` : ''}`} role="img" aria-label={ariaLabel} />;
}
