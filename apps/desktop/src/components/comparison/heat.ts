/**
 * Heatmap colour model.
 *
 * The default palette is a *diverging* scale around the baseline player:
 * zero difference is neutral, higher values get cooler/bluer, lower values get
 * warmer/redder, with five steps per direction. A sequential palette (absolute
 * 1–20 magnitude) is available as an alternative and never replaces the
 * diverging default.
 *
 * Colours are hex literals because ECharts paints into a canvas and cannot read
 * CSS custom properties; the same stops are mirrored in the visible HTML legend
 * so the chart and the legend can never disagree.
 */

export type HeatPalette = 'diverging' | 'sequential';

export interface HeatBand {
  key: string;
  label: string;
  range: string;
  color: string;
  /** Inclusive lower bound of the difference (delta against the baseline). */
  min: number;
  /** Exclusive upper bound; `Number.POSITIVE_INFINITY` for the open ends. */
  max: number;
}

export const DIVERGING_BANDS: HeatBand[] = [
  { key: 'low-5', label: '大幅偏低', range: '−10 及以下', color: '#b91c1c', min: Number.NEGATIVE_INFINITY, max: -10 },
  { key: 'low-4', label: '偏低', range: '−9 ~ −7', color: '#dc2626', min: -10, max: -7 },
  { key: 'low-3', label: '略偏低', range: '−6 ~ −5', color: '#ef4444', min: -7, max: -5 },
  { key: 'low-2', label: '小幅偏低', range: '−4 ~ −3', color: '#f87171', min: -5, max: -3 },
  { key: 'low-1', label: '轻微偏低', range: '−2 ~ −1', color: '#fca5a5', min: -3, max: -1 },
  { key: 'neutral', label: '持平', range: '0', color: '#3f4d63', min: -1, max: 1 },
  { key: 'high-1', label: '轻微偏高', range: '+1 ~ +2', color: '#bfdbfe', min: 1, max: 3 },
  { key: 'high-2', label: '小幅偏高', range: '+3 ~ +4', color: '#93c5fd', min: 3, max: 5 },
  { key: 'high-3', label: '略偏高', range: '+5 ~ +6', color: '#60a5fa', min: 5, max: 7 },
  { key: 'high-4', label: '偏高', range: '+7 ~ +9', color: '#3b82f6', min: 7, max: 10 },
  { key: 'high-5', label: '大幅偏高', range: '+10 及以上', color: '#1d4ed8', min: 10, max: Number.POSITIVE_INFINITY },
];

export const SEQUENTIAL_BANDS: HeatBand[] = [
  { key: 'abs-1', label: '很低', range: '1 ~ 4', color: '#075985', min: 1, max: 5 },
  { key: 'abs-2', label: '偏低', range: '5 ~ 8', color: '#0369a1', min: 5, max: 9 },
  { key: 'abs-3', label: '中等', range: '9 ~ 12', color: '#0284c7', min: 9, max: 13 },
  { key: 'abs-4', label: '偏高', range: '13 ~ 16', color: '#38bdf8', min: 13, max: 17 },
  { key: 'abs-5', label: '很高', range: '17 ~ 20', color: '#7dd3fc', min: 17, max: Number.POSITIVE_INFINITY },
];

/** Baseline missing: the cell is drawn neutral and labelled, never as a delta. */
export const UNBASED_COLOR = '#2f3d51';

export function bandsFor(palette: HeatPalette): HeatBand[] {
  return palette === 'sequential' ? SEQUENTIAL_BANDS : DIVERGING_BANDS;
}

export function bandFor(palette: HeatPalette, delta: number): HeatBand {
  const bands = bandsFor(palette);
  for (const band of bands) {
    if (delta >= band.min && delta < band.max) return band;
  }
  return bands[bands.length - 1] as HeatBand;
}

/** `+3` / `−5` / `0`; used both inside cells and in tooltips. */
export function formatDelta(delta: number): string {
  if (delta === 0) return '0';
  return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
}

/**
 * Cell labels must stay readable on both ends of the diverging scale, so the
 * text colour follows the band luminance instead of being constant.
 */
export function textColorFor(hex: string): string {
  const value = hex.replace('#', '');
  const red = parseInt(value.slice(0, 2), 16) / 255;
  const green = parseInt(value.slice(2, 4), 16) / 255;
  const blue = parseInt(value.slice(4, 6), 16) / 255;
  const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
  return luminance > 0.45 ? '#0a1018' : '#e9eff7';
}
