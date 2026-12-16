/**
 * ECharts is registered explicitly so the renderer bundle only ships what the
 * comparison page actually draws. Import this module before any chart renders.
 */
import { use } from 'echarts/core';
import { BarChart, RadarChart } from 'echarts/charts';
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
  RadarChart,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

// ---------- Theme tokens (read from the shared CSS custom properties) ----------

export interface ChartTokens {
  readonly ink: string;
  readonly muted: string;
  readonly line: string;
  readonly surface: string;
  readonly tooltipBg: string;
  readonly tooltipBorder: string;
  readonly cellBorder: string;
  readonly emphasisBorder: string;
  readonly warning: string;
  readonly scoreFull: string;
  readonly scorePartial: string;
  readonly scoreLow: string;
  readonly unbased: string;
  readonly splitArea: readonly [string, string];
  readonly series: readonly string[];
}

/**
 * Canvas cannot consume `var(--…)`, so resolve the shared tokens once per
 * theme and hand ECharts concrete colours. No palette is duplicated here:
 * `styles/tokens.css` remains the single source of truth for both themes.
 */
function readChartTokens(theme: ThemeName): ChartTokens {
  const root = document.documentElement;
  const previous = root.dataset.theme;
  if (previous !== theme) root.dataset.theme = theme;
  try {
    const style = getComputedStyle(root);
    const value = (name: string) => style.getPropertyValue(name).trim();
    const ink = value('--color-text-primary');
    return {
      ink,
      muted: value('--color-text-secondary'),
      line: value('--color-line-strong'),
      surface: value('--color-surface-2'),
      tooltipBg: value('--color-surface-1'),
      tooltipBorder: value('--color-line-strong'),
      cellBorder: value('--color-surface-0'),
      emphasisBorder: value('--color-text-primary'),
      warning: value('--color-warning'),
      scoreFull: value('--color-status-verified'),
      scorePartial: value('--color-warning'),
      scoreLow: value('--color-danger'),
      unbased: value('--color-line-subtle'),
      splitArea: [
        `color-mix(in srgb, ${ink} 3%, transparent)`,
        `color-mix(in srgb, ${ink} 7%, transparent)`,
      ],
      series: [1, 2, 3, 4, 5, 6].map((index) => value(`--color-series-${index}`)),
    };
  } finally {
    if (previous === undefined) delete root.dataset.theme;
    else if (previous !== theme) root.dataset.theme = previous;
  }
}

export type ThemeName = EffectiveTheme;

/** Resolve chart colours for a theme through the shared design tokens. */
export function chartTokens(theme: ThemeName): ChartTokens {
  return readChartTokens(theme);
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
