import { useMemo, useState } from 'react';
import { attributeLabel } from '@shared/labels';
import { EChart } from '../charts/EChart';
import { useChartTokens } from '../charts/echartsSetup';
import {
  bandsFor,
  bandFor,
  formatDelta,
  textColorFor,
  type HeatBand,
  type HeatPalette,
} from './heat';
import type { ComparisonResult } from '@shared/types';

interface CellValue {
  x: number;
  y: number;
  value: number | null;
  delta: number | null;
  status: string | undefined;
}

/**
 * Player × attribute heatmap.
 *
 * Colour encodes the difference against the baseline player (first selected):
 * zero is neutral, lower is warm, higher is cool, five steps per direction. A
 * sequential 1–20 palette is available as an alternative. Missing cells are not
 * emitted at all, so nothing is ever painted as 0; unconfirmed cells keep their
 * colour but get a dashed amber border and a `未确认` tooltip marker.
 */
export function HeatmapPanel({ result }: { result: ComparisonResult }) {
  const [onlyDiff, setOnlyDiff] = useState(true);
  const [palette, setPalette] = useState<HeatPalette>('diverging');
  const tokens = useChartTokens();

  const { attributes, metricByKey } = useMemo(() => {
    const map = new Map(result.metrics.map((metric) => [metric.key, metric]));
    const keys = result.metrics
      .filter((metric) => Object.values(metric.values).some((value) => value !== null && value !== undefined))
      .filter((metric) => {
        if (!onlyDiff) return true;
        // A metric where one player's value is missing is a real difference: the
        // missing cell must stay visible instead of being filtered away.
        const hasMissing = Object.values(metric.values).some(
          (value) => value === null || value === undefined,
        );
        return hasMissing || (metric.spread !== null && Math.abs(metric.spread) > 0);
      })
      .map((metric) => metric.key);
    return { attributes: keys, metricByKey: map };
  }, [onlyDiff, result.metrics]);

  const cells = useMemo<CellValue[]>(() => {
    const list: CellValue[] = [];
    result.players.forEach((player, rowIndex) => {
      const uid = String(player.player_uid);
      attributes.forEach((attribute, columnIndex) => {
        const metric = metricByKey.get(attribute);
        const value = metric?.values[uid];
        const delta = metric?.baseline_deltas[uid];
        list.push({
          x: columnIndex,
          y: rowIndex,
          value: value ?? null,
          delta: value === null || value === undefined ? null : (delta ?? null),
          status: metric?.statuses[uid],
        });
      });
    });
    return list;
  }, [attributes, metricByKey, result.players]);

  const summary = useMemo(() => {
    const counts = { higher: 0, lower: 0, equal: 0, unbased: 0, missing: 0, unconfirmed: 0 };
    for (const cell of cells) {
      if (cell.value === null) {
        counts.missing += 1;
        continue;
      }
      if (cell.status === 'unconfirmed') counts.unconfirmed += 1;
      if (cell.delta === null) {
        counts.unbased += 1;
        continue;
      }
      if (cell.delta > 0) counts.higher += 1;
      else if (cell.delta < 0) counts.lower += 1;
      else counts.equal += 1;
    }
    return counts;
  }, [cells]);

  const missingCount = useMemo(() => {
    const counts = new Map<number, number>();
    for (const player of result.players) {
      let missing = 0;
      for (const attribute of attributes) {
        const value = metricByKey.get(attribute)?.values[String(player.player_uid)];
        if (value === null || value === undefined) missing += 1;
      }
      counts.set(player.player_uid, missing);
    }
    return counts;
  }, [attributes, metricByKey, result.players]);

  const bands = bandsFor(palette);

  const option = useMemo(() => {
    const data = cells
      .filter((cell) => cell.value !== null)
      .map((cell) => {
        const delta = cell.delta;
        const color =
          delta === null ? tokens.unbased : bandFor(palette, delta).color;
        const unconfirmed = cell.status === 'unconfirmed';
        return {
          value: [cell.x, cell.y, delta ?? 0] as [number, number, number],
          unbased: delta === null,
          label: { color: textColorFor(color) },
          itemStyle: {
            color,
            borderColor: unconfirmed ? tokens.warning : tokens.cellBorder,
            borderWidth: unconfirmed ? 2 : 1,
            borderType: unconfirmed ? 'dashed' : 'solid',
          },
        };
      });

    return {
      backgroundColor: 'transparent',
      grid: { left: 104, right: 18, top: 12, bottom: 82 },
      tooltip: {
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.ink, fontSize: 11 },
        formatter: (params: { data?: { value?: [number, number, number] } }) => {
          const [x, y] = params.data?.value ?? [0, 0, 0];
          const player = result.players[y];
          const attribute = attributes[x];
          if (!player || !attribute) return '';
          const metric = metricByKey.get(attribute);
          const uid = String(player.player_uid);
          const value = metric?.values[uid];
          const status = metric?.statuses[uid];
          const base = metric?.values[String(result.baseline_uid)];
          const delta = metric?.baseline_deltas[uid] ?? null;
          const deltaText =
            value === null || value === undefined
              ? '缺失，不参与着色与差值'
              : delta === null
                ? '基线缺失，不计算差值'
                : `相对 ${result.players[0]?.name ?? '基线'}：${formatDelta(Math.round(delta))}（${bandFor(palette, delta).label}）`;
          const lines = [
            `${player.name ?? `#${player.player_uid}`} · ${attributeLabel(attribute)}`,
            `数值：${value ?? '—'}${status === 'unconfirmed' ? '（未确认）' : status === 'missing' ? '（缺失）' : ''}`,
            `基数值：${base ?? '—'}`,
            deltaText,
          ];
          if (status === 'unconfirmed') lines.push('该字段状态为 unconfirmed，颜色仅供参考。');
          return lines.join('<br/>');
        },
      },
      xAxis: {
        type: 'category',
        data: attributes.map((attribute) => attributeLabel(attribute)),
        splitArea: { show: false },
        axisLabel: { color: tokens.muted, fontSize: 9, rotate: 60, interval: 0 },
        axisLine: { lineStyle: { color: tokens.line } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        data: result.players.map((player, index) => {
          const missing = missingCount.get(player.player_uid) ?? 0;
          const name = player.name ?? `#${player.player_uid}`;
          const suffix = `${missing > 0 ? `（缺 ${missing}）` : ''}${index === 0 ? ' · 基线' : ''}`;
          return `${name}${suffix}`;
        }),
        axisLabel: { color: tokens.muted, fontSize: 10 },
        axisLine: { lineStyle: { color: tokens.line } },
        axisTick: { show: false },
        splitArea: { show: false },
      },
      series: [
        {
          type: 'heatmap',
          data,
          label: {
            show: true,
            color: tokens.ink,
            fontSize: 7,
            rotate: 90,
            formatter: (params: { data?: { value?: [number, number, number]; unbased?: boolean } }) => {
              if (params.data?.unbased) return '—';
              const delta = params.data?.value?.[2] ?? 0;
              return formatDelta(Math.round(delta));
            },
          },
          itemStyle: { borderColor: tokens.cellBorder, borderWidth: 1 },
          emphasis: { itemStyle: { borderColor: tokens.emphasisBorder, borderWidth: 1 } },
        },
      ],
      animationDuration: 180,
    };
  }, [attributes, cells, metricByKey, missingCount, palette, result.baseline_uid, result.players, tokens]);

  const ariaLabel =
    `球员属性热力图，${result.players.length} 名球员、${attributes.length} 个属性；` +
    `偏高 ${summary.higher} 格、持平 ${summary.equal} 格、偏低 ${summary.lower} 格、` +
    `缺失 ${summary.missing} 格、未确认 ${summary.unconfirmed} 格。${palette === 'diverging' ? '发散色阶（相对基线）' : '顺序色阶（绝对 1–20）'}。`;

  return (
    <section className="card" data-testid="compare-heatmap-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div>
          <h2 className="text-12 font-semibold text-ink">属性热力图</h2>
          <p className="mt-0.5 text-10 text-muted">
            行=球员，列=属性，单元格数字=相对基线的差值；空格表示该球员缺少该属性（不填 0）。
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-10 text-muted">
            <input
              type="checkbox"
              className="accent-accent"
              checked={onlyDiff}
              onChange={(event) => setOnlyDiff(event.target.checked)}
              data-testid="compare-heatmap-only-diff"
            />
            仅显示有差异的属性
          </label>
          <div className="flex items-center gap-1" role="group" aria-label="热力图色阶">
            <button
              type="button"
              className="chip-button"
              data-active={palette === 'diverging'}
              data-testid="compare-heatmap-palette-diverging"
              onClick={() => setPalette('diverging')}
            >
              发散（相对基线）
            </button>
            <button
              type="button"
              className="chip-button"
              data-active={palette === 'sequential'}
              data-testid="compare-heatmap-palette-sequential"
              onClick={() => setPalette('sequential')}
            >
              顺序（绝对值）
            </button>
          </div>
        </div>
      </div>

      {attributes.length === 0 ? (
        <div className="px-4 py-8 text-center text-11 text-muted" data-testid="compare-heatmap-empty">
          当前球员在这些属性上没有可比较的差异数据。
        </div>
      ) : (
        <EChart option={option} height={Math.max(240, 92 + result.players.length * 46)} testId="compare-heatmap" ariaLabel={ariaLabel} />
      )}

      <div
        className="flex flex-col gap-2 border-t border-line px-4 py-2.5"
        data-testid="compare-heatmap-legend"
        data-palette={palette}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {bands.map((band: HeatBand) => (
            <span key={band.key} className="inline-flex items-center gap-1.5 text-10 text-muted">
              <span
                className="inline-block h-[10px] w-[16px] shrink-0 rounded-cell border border-black/40"
                style={{ backgroundColor: band.color }}
                data-band={band.key}
                data-color={band.color}
                data-range={band.range}
                title={`${band.label} ${band.range}`}
              />
              <span className="whitespace-nowrap text-faint">{band.range}</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-10 text-muted">
            <span
              className="inline-block h-[10px] w-[14px] rounded-cell border border-warning/70"
              style={{ backgroundColor: tokens.unbased }}
              data-band="unbased"
              title="基线球员缺少该属性，不计算差值"
            />
            <span className="text-faint">基线缺失</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-10 text-muted">
            <span className="inline-block h-[10px] w-[14px] rounded-cell border-2 border-dashed border-warning" data-band="unconfirmed-border" />
            <span className="text-faint">未确认（虚框）</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-10 text-muted">
            <span className="inline-block h-[10px] w-[14px] rounded-cell border border-line bg-transparent" data-band="missing-none" />
            <span className="text-faint">缺失（不绘制）</span>
          </span>
        </div>
        <p className="text-10 text-faint" data-testid="compare-heatmap-summary">
          共 {attributes.length} 个属性列：偏高 {summary.higher} 格 · 持平 {summary.equal} 格 · 偏低 {summary.lower} 格 · 基线缺失 {summary.unbased} 格 · 缺失 {summary.missing} 格（不绘制，绝不按 0）· 未确认 {summary.unconfirmed} 格（虚框）。
        </p>
      </div>
    </section>
  );
}
