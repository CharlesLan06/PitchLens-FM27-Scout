/**
 * ECharts is registered explicitly so the renderer bundle only ships what the
 * comparison page actually draws. Import this module before any chart renders.
 */
import { use } from 'echarts/core';
import { BarChart, HeatmapChart, RadarChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { useTheme, type EffectiveTheme } from '../../lib/theme';

use([
  BarChart,
  HeatmapChart,
  RadarChart,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

// ---------- Theme tokens (mirror of Tailwind design tokens) ----------

const DARK = {
  ink: '#e9eff7',
  muted: '#8ca0b8',
  line: 'rgba(148, 163, 184, 0.24)',
  surface: 'rgba(18, 27, 39, 0.6)',
  tooltipBg: 'rgba(18, 27, 39, 0.97)',
  tooltipBorder: '#334961',
  cellBorder: 'rgba(10, 14, 20, 0.9)',
  emphasisBorder: '#e9eff7',
  warning: '#f4b860',
  scoreFull: '#22c987',
  scorePartial: '#f4b860',
  scoreLow: '#f07373',
  unbased: '#2f3d51',
  splitArea: ['rgba(148, 163, 184, 0.03)', 'rgba(148, 163, 184, 0.07)'] as const,
} as const;

const LIGHT = {
  ink: '#111827',
  muted: '#4b5563',
  line: 'rgba(100, 116, 139, 0.26)',
  surface: 'rgba(244, 246, 248, 0.7)',
  tooltipBg: 'rgba(255, 255, 255, 0.97)',
  tooltipBorder: '#a8b6c4',
  cellBorder: 'rgba(255, 255, 255, 0.9)',
  emphasisBorder: '#111827',
  warning: '#b45309',
  scoreFull: '#15804d',
  scorePartial: '#b45309',
  scoreLow: '#dc2626',
  unbased: '#cbd5e1',
  splitArea: ['rgba(100, 116, 139, 0.04)', 'rgba(100, 116, 139, 0.09)'] as const,
} as const;

export const CHART_COLORS = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#0891b2',
] as const;

export type ChartTokens = typeof DARK | typeof LIGHT;

// Legacy dark constants kept for any import that cannot re-render on theme
// change; panels now read `useChartTokens()` instead.
const DARK_ONLY = DARK;
export const CHART_INK = DARK_ONLY.ink;
export const CHART_MUTED = DARK_ONLY.muted;
export const CHART_LINE = DARK_ONLY.line;
export const CHART_SURFACE = DARK_ONLY.surface;

export type ThemeName = EffectiveTheme;

/** Resolve ink/muted/line/surface colours for the current data-theme. */
export function chartTokens(theme: ThemeName): ChartTokens {
  return theme === 'light' ? LIGHT : DARK;
}

/** Hook: chart colours that re-render whenever the effective theme changes. */
export function useChartTokens(): ChartTokens {
  const { effective } = useTheme();
  return chartTokens(effective);
}

/** Apply a light or dark ECharts theme object to an existing chart instance. */
export function applyChartTheme(chart: import('echarts/core').ECharts, theme: ThemeName): void {
  const tokens = chartTokens(theme);
  chart.setOption(
    {
      // Transparent so the chart blends into the surface it sits on in both
      // themes instead of painting a hard rectangle.
      backgroundColor: 'transparent',
      textStyle: {
        color: tokens.ink,
        fontSize: 12,
        fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
      },
      tooltip: {
        textStyle: { color: tokens.ink },
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        borderWidth: 1,
      },
      legend: { textStyle: { color: tokens.muted }, inactiveColor: tokens.muted },
      axisLine: { lineStyle: { color: tokens.line } },
      axisLabel: { color: tokens.muted },
      splitLine: { lineStyle: { color: tokens.line } },
      grid: { borderColor: tokens.line },
    },
    { notMerge: false },
  );
}
