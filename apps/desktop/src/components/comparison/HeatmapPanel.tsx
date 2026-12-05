import { useMemo, useState } from 'react';
import { attributeLabel } from '@shared/labels';
import { EChart } from '../charts/EChart';
import { CHART_INK, CHART_LINE, CHART_MUTED } from '../charts/echartsSetup';
import { heatmapTooltipLine } from './tooltips';
import type { ComparisonResult } from '@shared/types';

const HEAT_COLORS = ['#1e293b', '#0f766e', '#0d9488', '#14b8a6', '#2dd4bf', '#5eead4', '#a7f3d0'];

/**
 * Player × attribute heatmap. Cells with a missing value are not emitted as
 * data points at all, so nothing is drawn as 0; the left axis states the gap
 * count per player.
 */
export function HeatmapPanel({ result }: { result: ComparisonResult }) {
  const [onlyDiff, setOnlyDiff] = useState(true);

  const { attributes, metricByKey } = useMemo(() => {
    const map = new Map(result.metrics.map((metric) => [metric.key, metric]));
    const attributesWithData = result.metrics
      .filter((metric) => Object.values(metric.values).some((value) => value !== null && value !== undefined))
      .filter((metric) => (onlyDiff ? metric.spread !== null && Math.abs(metric.spread) > 0 : true))
      .map((metric) => metric.key);
    return { attributes: attributesWithData, metricByKey: map };
  }, [onlyDiff, result.metrics]);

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

  const option = useMemo(() => {
    const data: Array<[number, number, number]> = [];
    result.players.forEach((player, rowIndex) => {
      attributes.forEach((attribute, columnIndex) => {
        const value = metricByKey.get(attribute)?.values[String(player.player_uid)];
        if (value !== null && value !== undefined) data.push([columnIndex, rowIndex, value]);
      });
    });

    return {
      backgroundColor: 'transparent',
      grid: { left: 96, right: 16, top: 12, bottom: 74 },
      tooltip: {
        backgroundColor: 'rgba(2, 6, 23, 0.92)',
        borderColor: CHART_LINE,
        textStyle: { color: CHART_INK, fontSize: 11 },
        formatter: (params: { data?: [number, number, number] }) => {
          const [x, y, value] = params.data ?? [0, 0, 0];
          const player = result.players[y];
          const attribute = attributes[x];
          if (!player || !attribute) return '';
          return heatmapTooltipLine({
            playerLabel: player.name ?? `#${player.player_uid}`,
            attribute,
            value,
            status: metricByKey.get(attribute)?.statuses[String(player.player_uid)],
          });
        },
      },
      xAxis: {
        type: 'category',
        data: attributes.map((attribute) => attributeLabel(attribute)),
        splitArea: { show: false },
        axisLabel: { color: CHART_MUTED, fontSize: 9, rotate: 60, interval: 0 },
        axisLine: { lineStyle: { color: CHART_LINE } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        data: result.players.map((player) => {
          const missing = missingCount.get(player.player_uid) ?? 0;
          const name = player.name ?? `#${player.player_uid}`;
          return missing > 0 ? `${name}（缺 ${missing}）` : name;
        }),
        axisLabel: { color: CHART_MUTED, fontSize: 10 },
        axisLine: { lineStyle: { color: CHART_LINE } },
        axisTick: { show: false },
        splitArea: { show: false },
      },
      visualMap: {
        min: 1,
        max: 20,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 6,
        itemWidth: 10,
        itemHeight: 120,
        textStyle: { color: CHART_MUTED, fontSize: 9 },
        inRange: { color: HEAT_COLORS },
        text: ['20 高', '1 低'],
      },
      series: [
        {
          type: 'heatmap',
          data,
          itemStyle: { borderColor: 'rgba(15, 23, 42, 0.85)', borderWidth: 1 },
          emphasis: { itemStyle: { borderColor: '#5eead4', borderWidth: 1 } },
        },
      ],
      animationDuration: 200,
    };
  }, [attributes, metricByKey, missingCount, result.players]);

  return (
    <section className="card" data-testid="compare-heatmap-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div>
          <h2 className="text-[12px] font-semibold text-ink">属性热力图</h2>
          <p className="mt-0.5 text-[10px] text-muted">
            行=球员，列=属性；空格表示该球员缺少该属性（不填 0），色阶 1–20。
          </p>
        </div>
        <label className="flex items-center gap-1.5 text-[10px] text-muted">
          <input
            type="checkbox"
            className="accent-emerald-400"
            checked={onlyDiff}
            onChange={(event) => setOnlyDiff(event.target.checked)}
            data-testid="compare-heatmap-only-diff"
          />
          仅显示有差异的属性
        </label>
      </div>

      {attributes.length === 0 ? (
        <div className="px-4 py-8 text-center text-[11px] text-muted" data-testid="compare-heatmap-empty">
          当前球员在这些属性上没有可比较的差异数据。
        </div>
      ) : (
        <EChart
          option={option}
          height={Math.max(220, 58 + result.players.length * 46)}
          testId="compare-heatmap"
          ariaLabel="球员属性热力图"
        />
      )}
      <p className="border-t border-line px-4 py-2 text-[10px] text-faint">
        共 {attributes.length} 个属性列；空白格 = missing，绝不按 0 绘制。
      </p>
    </section>
  );
}
