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

/** Palette shared with the Tailwind theme so charts sit inside the dark UI. */
export const CHART_COLORS = [
  '#5eead4',
  '#93c5fd',
  '#fca5a5',
  '#fcd34d',
  '#c4b5fd',
  '#86efac',
] as const;

export const CHART_INK = '#e2e8f0';
export const CHART_MUTED = '#94a3b8';
export const CHART_LINE = 'rgba(148, 163, 184, 0.25)';
export const CHART_SURFACE = 'rgba(15, 23, 42, 0.6)';
