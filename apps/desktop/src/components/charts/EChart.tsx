import { useEffect, useRef } from 'react';
import { init, type ECharts, type EChartsCoreOption } from 'echarts/core';
import './echartsSetup';

/**
 * Thin imperative wrapper: ECharts owns the canvas, React only owns the option.
 * `setOption(..., { notMerge: true })` keeps removed series from lingering when
 * the player selection shrinks.
 */
export function EChart({
  option,
  height = 320,
  className = '',
  testId,
  ariaLabel,
}: {
  option: EChartsCoreOption;
  height?: number;
  className?: string;
  testId?: string;
  ariaLabel: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const chart = init(host, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(host);
    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return (
    <div
      ref={hostRef}
      className={className}
      style={{ height }}
      data-testid={testId}
      role="img"
      aria-label={ariaLabel}
    />
  );
}
