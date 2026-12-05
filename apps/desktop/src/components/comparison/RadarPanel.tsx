import { useMemo, useState } from 'react';
import { ATTRIBUTE_GROUPS, attributeLabel } from '@shared/labels';
import { EChart } from '../charts/EChart';
import { CHART_COLORS, CHART_INK, CHART_LINE, CHART_MUTED } from '../charts/echartsSetup';
import { Notice } from '../ui';
import { DEFAULT_RADAR_ATTRIBUTES, attributeCompleteForAll } from './weights';
import { radarTooltipLines } from './tooltips';
import type { ComparisonResult } from '@shared/types';

const MAX_DIMENSIONS = 12;

/**
 * Radar of raw attribute values. A dimension is only drawn when every selected
 * player has a real value for it — missing dimensions are skipped and listed,
 * never painted as 0.
 */
export function RadarPanel({ result }: { result: ComparisonResult }) {
  const [dimensions, setDimensions] = useState<string[]>(DEFAULT_RADAR_ATTRIBUTES);
  const [pickerOpen, setPickerOpen] = useState(false);
  const uids = useMemo(() => result.players.map((player) => player.player_uid), [result.players]);

  const { drawn, skipped } = useMemo(() => {
    const drawnList: string[] = [];
    const skippedList: string[] = [];
    for (const attribute of dimensions) {
      if (attributeCompleteForAll(result, attribute, uids)) drawnList.push(attribute);
      else skippedList.push(attribute);
    }
    return { drawn: drawnList, skipped: skippedList };
  }, [dimensions, result, uids]);

  const metricByKey = useMemo(() => {
    const map = new Map(result.metrics.map((metric) => [metric.key, metric]));
    return map;
  }, [result.metrics]);

  const option = useMemo(() => {
    const indicator = drawn.map((attribute) => ({
      name: attributeLabel(attribute),
      max: 20,
      min: 0,
    }));
    return {
      backgroundColor: 'transparent',
      color: [...CHART_COLORS],
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(2, 6, 23, 0.92)',
        borderColor: CHART_LINE,
        textStyle: { color: CHART_INK, fontSize: 11 },
        formatter: (params: { seriesName?: string; dataIndex?: number; value?: number[] }) => {
          const name = params.seriesName ?? '';
          const values = params.value ?? [];
          const index = params.dataIndex ?? 0;
          const uid = result.players[index]?.player_uid;
          return radarTooltipLines({
            seriesName: name,
            values,
            attributes: drawn,
            statusOf: (attribute) =>
              uid !== undefined
                ? metricByKey.get(attribute)?.statuses[String(uid)]
                : ('missing' as const),
          });
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: CHART_MUTED, fontSize: 10 },
        itemWidth: 10,
        itemHeight: 8,
        data: result.players.map((player) => player.name ?? `#${player.player_uid}`),
      },
      radar: {
        center: ['50%', '46%'],
        radius: '60%',
        indicator,
        splitLine: { lineStyle: { color: CHART_LINE } },
        splitArea: { areaStyle: { color: ['rgba(148,163,184,0.03)', 'rgba(148,163,184,0.07)'] } },
        axisLine: { lineStyle: { color: CHART_LINE } },
        axisName: { color: CHART_MUTED, fontSize: 10 },
      },
      series: [
        {
          type: 'radar',
          symbolSize: 3,
          lineStyle: { width: 1.5 },
          areaStyle: { opacity: 0.06 },
          data: result.players.map((player) => {
            const uid = player.player_uid;
            return {
              name: player.name ?? `#${uid}`,
              value: drawn.map((attribute) => {
                const value = metricByKey.get(attribute)?.values[String(uid)];
                return value === null || value === undefined ? null : value;
              }),
            };
          }),
        },
      ],
      animationDuration: 240,
    };
  }, [drawn, metricByKey, result.players, uids]);

  const toggleAll = (checked: boolean, groupId: string) => {
    const group = ATTRIBUTE_GROUPS.find((entry) => entry.id === groupId);
    if (!group) return;
    setDimensions((current) => {
      const withoutGroup = current.filter((attribute) => !group.fields.includes(attribute));
      if (!checked) return withoutGroup;
      const additions = group.fields.filter(
        (attribute) => !withoutGroup.includes(attribute),
      );
      return [...withoutGroup, ...additions].slice(0, MAX_DIMENSIONS);
    });
  };

  const canDraw = drawn.length >= 3;

  return (
    <section className="card" data-testid="compare-radar-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div>
          <h2 className="text-[12px] font-semibold text-ink">雷达图</h2>
          <p className="mt-0.5 text-[10px] text-muted">
            维度使用原始属性值（1–20），不使用加权分；missing 维度直接跳过。
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost h-7 px-2 text-[11px]"
          onClick={() => setPickerOpen((value) => !value)}
          aria-expanded={pickerOpen}
          data-testid="compare-radar-pick"
        >
          维度 {drawn.length}/{MAX_DIMENSIONS}
        </button>
      </div>

      {pickerOpen ? (
        <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
          {ATTRIBUTE_GROUPS.map((group) => (
            <div key={group.id}>
              <label className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold text-ink">
                <input
                  type="checkbox"
                  className="accent-emerald-400"
                  checked={group.fields.every((field) => dimensions.includes(field))}
                  onChange={(event) => toggleAll(event.target.checked, group.id)}
                  data-testid={`radar-group-${group.id}`}
                />
                {group.label}
              </label>
              <div className="grid grid-cols-2 gap-x-2">
                {group.fields.map((field) => {
                  const checked = dimensions.includes(field);
                  const disabled = !checked && dimensions.length >= MAX_DIMENSIONS;
                  return (
                    <label
                      key={field}
                      className={`flex items-center gap-1 text-[10px] ${
                        disabled ? 'text-faint/50' : 'text-muted'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="accent-emerald-400"
                        checked={checked}
                        disabled={disabled}
                        onChange={(event) =>
                          setDimensions((current) =>
                            event.target.checked
                              ? [...current, field].slice(0, MAX_DIMENSIONS)
                              : current.filter((entry) => entry !== field),
                          )
                        }
                        data-testid={`radar-dim-${field}`}
                      />
                      {attributeLabel(field)}
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {skipped.length > 0 ? (
        <div className="px-4 pt-3">
          <Notice tone="warn" title={`已跳过 ${skipped.length} 个维度（并非 0 值）`}>
            <span data-testid="compare-radar-skipped">
              {skipped.map((attribute) => attributeLabel(attribute)).join('、')}
            </span>
            <span className="text-faint">　—　这些维度至少有一名球员缺数据，绘成 0 会误导，因此直接省略。</span>
          </Notice>
        </div>
      ) : null}

      {canDraw ? (
        <div className="px-2 py-2">
          <EChart option={option} height={360} testId="compare-radar" ariaLabel="球员属性雷达图" />
        </div>
      ) : (
        <div className="px-4 py-8 text-center text-[11px] text-muted" data-testid="compare-radar-empty">
          可用维度不足 3 个，暂时无法绘制雷达图。请增加维度或更换球员。
        </div>
      )}
    </section>
  );
}
