import { useMemo, useState } from 'react';
import { ATTRIBUTE_GROUPS, attributeLabel } from '@shared/labels';
import { EChart } from '../charts/EChart';
import { useChartTokens } from '../charts/echartsSetup';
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
  const tokens = useChartTokens();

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
      color: [...tokens.series],
      tooltip: {
        trigger: 'item',
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.ink, fontSize: 12 },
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
        icon: 'circle',
        textStyle: { color: tokens.muted, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 8,
        itemGap: 16,
        data: result.players.map((player) => player.name ?? `#${player.player_uid}`),
      },
      radar: {
        center: ['50%', '47%'],
        radius: '62%',
        indicator,
        splitLine: { lineStyle: { color: tokens.line } },
        splitArea: { areaStyle: { color: [...tokens.splitArea] } },
        axisLine: { lineStyle: { color: tokens.line } },
        axisName: { color: tokens.muted, fontSize: 11 },
      },
      series: [
        {
          type: 'radar',
          symbolSize: 4,
          lineStyle: { width: 1.8 },
          areaStyle: { opacity: 0.08 },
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
  }, [drawn, metricByKey, result.players, tokens, uids]);

  const toggleAll = (checked: boolean, groupId: string) => {
    const group = ATTRIBUTE_GROUPS.find((entry) => entry.id === groupId);
    if (!group) return;
    setDimensions((current) => {
      const withoutGroup = current.filter((attribute) => !group.fields.includes(attribute));
      if (!checked) return withoutGroup;
      const additions = group.fields.filter((attribute) => !withoutGroup.includes(attribute));
      return [...withoutGroup, ...additions].slice(0, MAX_DIMENSIONS);
    });
  };

  const canDraw = drawn.length >= 3;

  return (
    <section className="card overflow-hidden" data-testid="compare-radar-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-5 py-3.5">
        <div>
          <h2 className="text-16 font-semibold tracking-tight text-text-primary">雷达图</h2>
          <p className="mt-1 text-11 leading-5 text-text-muted">
            维度使用原始属性值（1–20），不使用加权分；缺失的维度直接跳过，不按 0 绘制。
          </p>
        </div>
        <button
          type="button"
          className={`btn h-8 px-3 text-11 ${pickerOpen ? 'btn-secondary' : 'btn-ghost'}`}
          onClick={() => setPickerOpen((value) => !value)}
          aria-expanded={pickerOpen}
          data-testid="compare-radar-pick"
        >
          维度 {drawn.length}/{MAX_DIMENSIONS}
        </button>
      </div>

      {pickerOpen ? (
        <div className="grid gap-4 border-b border-line-subtle bg-surface-2/40 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
          {ATTRIBUTE_GROUPS.map((group) => (
            <div key={group.id}>
              <label className="mb-2 flex items-center gap-1.5 text-11 font-semibold text-text-primary">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={group.fields.every((field) => dimensions.includes(field))}
                  onChange={(event) => toggleAll(event.target.checked, group.id)}
                  data-testid={`radar-group-${group.id}`}
                />
                {group.label}
              </label>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                {group.fields.map((field) => {
                  const checked = dimensions.includes(field);
                  const disabled = !checked && dimensions.length >= MAX_DIMENSIONS;
                  return (
                    <label
                      key={field}
                      className={`flex items-center gap-1.5 text-11 ${
                        disabled ? 'text-text-muted/45' : 'text-text-secondary'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="accent-accent"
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
        <div className="px-5 pt-4">
          <Notice tone="warn" title={`已跳过 ${skipped.length} 个维度（并非 0 值）`}>
            <span data-testid="compare-radar-skipped">
              {skipped.map((attribute) => attributeLabel(attribute)).join('、')}
            </span>
            <span className="text-text-muted">　—　这些维度至少有一名球员缺数据，绘成 0 会误导，因此直接省略。</span>
          </Notice>
        </div>
      ) : null}

      {canDraw ? (
        <div className="px-3 py-2">
          <EChart option={option} height={380} testId="compare-radar" ariaLabel="球员属性雷达图" />
        </div>
      ) : (
        <div className="px-4 py-10 text-center text-12 text-text-muted" data-testid="compare-radar-empty">
          可用维度不足 3 个，暂时无法绘制雷达图。请增加维度或更换球员。
        </div>
      )}
    </section>
  );
}
