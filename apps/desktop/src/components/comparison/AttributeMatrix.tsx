import { Fragment, useMemo, useState } from 'react';
import { ATTRIBUTE_GROUPS, attributeLabel } from '@shared/labels';
import { StatusDot } from '../ui';
import type { ComparisonMetricRow, ComparisonResult } from '@shared/types';

function DeltaText({ delta }: { delta: number | null | undefined }) {
  if (delta === null || delta === undefined || delta === 0) return null;
  const positive = delta > 0;
  return (
    <span
      className={`ml-1 font-mono text-[9px] ${positive ? 'text-emerald-300/90' : 'text-rose-300/90'}`}
      aria-label={positive ? `高于基准 ${delta}` : `低于基准 ${Math.abs(delta)}`}
    >
      {positive ? '+' : ''}
      {delta}
    </span>
  );
}

/**
 * Full 52-attribute table grouped like the player profile. Values come from the
 * backend metric rows; a missing value renders as `—` with a status dot and is
 * never coerced to 0.
 */
export function AttributeMatrix({
  result,
  baselineUid,
}: {
  result: ComparisonResult;
  baselineUid: number;
}) {
  const [onlyWithData, setOnlyWithData] = useState(true);
  const byKey = useMemo(() => {
    const map = new Map<string, ComparisonMetricRow>();
    for (const metric of result.metrics) map.set(metric.key, metric);
    return map;
  }, [result.metrics]);

  const presentCount = useMemo(
    () =>
      result.metrics.filter((metric) =>
        Object.values(metric.values).some((value) => value !== null && value !== undefined),
      ).length,
    [result.metrics],
  );

  return (
    <section className="card" data-testid="compare-attribute-matrix">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div>
          <h2 className="text-[12px] font-semibold text-ink">属性对比</h2>
          <p className="mt-0.5 text-[10px] text-muted">
            共 52 项 · 有数据 {presentCount} 项 · 缺失显示「—」不按 0 计算
          </p>
        </div>
        <label className="flex items-center gap-1.5 text-[10px] text-muted">
          <input
            type="checkbox"
            className="accent-emerald-400"
            checked={onlyWithData}
            onChange={(event) => setOnlyWithData(event.target.checked)}
            data-testid="compare-matrix-only-data"
          />
          仅显示有数据的属性
        </label>
      </div>

      <div className="scroll-thin max-h-[560px] overflow-auto">
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-surface-1/95 backdrop-blur">
            <tr className="border-b border-line text-[10px] uppercase tracking-[0.08em] text-faint">
              <th className="min-w-[112px] px-3 py-2 font-semibold">属性</th>
              {result.players.map((player) => (
                <th key={player.player_uid} className="min-w-[92px] px-2 py-2 text-center font-semibold">
                  <span className="block truncate text-[10px] text-ink">
                    {player.name ?? `#${player.player_uid}`}
                  </span>
                  {player.player_uid === baselineUid ? (
                    <span className="font-normal text-emerald-300/80">基准</span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ATTRIBUTE_GROUPS.map((group) => {
              const rows = group.fields
                .map((field) => byKey.get(field))
                .filter((metric): metric is ComparisonMetricRow => Boolean(metric))
                .filter((metric) =>
                  onlyWithData
                    ? Object.values(metric.values).some(
                        (value) => value !== null && value !== undefined,
                      )
                    : true,
                );
              if (rows.length === 0) return null;
              return (
                <Fragment key={group.id}>
                  <tr className="bg-surface-2/60">
                    <td
                      colSpan={result.players.length + 1}
                      className="px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-faint"
                    >
                      {group.label}
                      <span className="ml-2 font-normal normal-case tracking-normal text-faint/80">
                        {group.description}
                      </span>
                    </td>
                  </tr>
                  {rows.map((metric) => {
                    const values = Object.values(metric.values);
                    const allMissing = values.every(
                      (value) => value === null || value === undefined,
                    );
                    return (
                      <tr
                        key={metric.key}
                        className="border-b border-line/40 hover:bg-surface-2/40"
                        data-testid={`matrix-row-${metric.key}`}
                      >
                        <th scope="row" className="px-3 py-1.5 text-[11px] font-normal text-muted">
                          {attributeLabel(metric.key)}
                          {allMissing ? (
                            <span className="ml-1.5 rounded bg-slate-700/60 px-1 py-0.5 text-[9px] text-slate-300">
                              全缺失
                            </span>
                          ) : null}
                        </th>
                        {result.players.map((player) => {
                          const uid = player.player_uid;
                          const value = metric.values[String(uid)];
                          const status = metric.statuses[String(uid)] ?? 'missing';
                          const delta = metric.baseline_deltas[String(uid)];
                          const leading = metric.leader_uids.includes(uid) && value !== null;
                          return (
                            <td
                              key={uid}
                              className="px-2 py-1.5 text-center font-mono text-[11px]"
                              data-testid={`matrix-cell-${metric.key}-${uid}`}
                              data-status={status}
                            >
                              {value === null || value === undefined ? (
                                <span className="inline-flex items-center gap-1 text-slate-500" title="缺失：不参与比较与评分">
                                  —
                                  <StatusDot status={status === 'not_applicable' ? 'not_applicable' : 'missing'} />
                                </span>
                              ) : (
                                <span className={leading ? 'font-semibold text-emerald-200' : 'text-ink'}>
                                  {value}
                                  <DeltaText delta={uid === baselineUid ? null : delta} />
                                  {status !== 'verified' ? (
                                    <span className="ml-1 inline-flex align-middle">
                                      <StatusDot status={status} />
                                    </span>
                                  ) : null}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-2 text-[10px] text-faint">
        <span className="inline-flex items-center gap-1">
          <StatusDot status="verified" /> verified
        </span>
        <span className="inline-flex items-center gap-1">
          <StatusDot status="unconfirmed" /> unconfirmed（数值可用但未对拍）
        </span>
        <span className="inline-flex items-center gap-1">
          <StatusDot status="missing" /> missing（不参与任何计算）
        </span>
        <span>绿色数字 = 该属性组内最高值（后端 leader_uids）</span>
      </div>
    </section>
  );
}
