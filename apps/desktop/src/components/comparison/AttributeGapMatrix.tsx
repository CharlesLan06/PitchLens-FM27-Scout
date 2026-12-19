import { useMemo, useState, type CSSProperties } from 'react';

import { ATTRIBUTE_GROUPS, STATUS_META, attributeLabel } from '@shared/labels';
import type { ComparisonMetricRow, ComparisonResult, FieldStatus } from '@shared/types';

const AXIS_MIN = 0;
const AXIS_MAX = 20;
const AXIS_TICKS = [0, 5, 10, 15, 20];
const SERIES_TOKENS = [
  'var(--color-series-1)',
  'var(--color-series-2)',
  'var(--color-series-3)',
  'var(--color-series-4)',
  'var(--color-series-5)',
  'var(--color-series-6)',
];
type MarkerShapeIndex = 0 | 1 | 2 | 3 | 4 | 5;
const LABEL_WIDTH = 112;
const VALUE_WIDTH = 52;
const VALUE_GAP = 6;

function seriesToken(index: number): string {
  return SERIES_TOKENS[index % SERIES_TOKENS.length] ?? SERIES_TOKENS[0] ?? 'currentColor';
}

/** One marker geometry per player slot, so identity never depends on colour alone. */
export function MarkerShape({
  index,
  hollow = false,
  size = 14,
}: {
  index: number;
  hollow?: boolean;
  size?: number;
}) {
  const shape = (index % 6) as MarkerShapeIndex;
  const common = {
    fill: hollow ? 'var(--color-surface-1)' : 'currentColor',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeDasharray: hollow ? '2.2 1.7' : undefined,
    strokeLinejoin: 'round' as const,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
      style={{ color: seriesToken(index) }}
      data-marker-shape={shape}
      data-marker-style={hollow ? 'hollow-dashed' : 'solid'}
    >
      {shape === 0 ? <circle cx="8" cy="8" r="4.7" {...common} /> : null}
      {shape === 1 ? <rect x="3.2" y="3.2" width="9.6" height="9.6" rx="1.1" {...common} /> : null}
      {shape === 2 ? <polygon points="8,2.2 13.8,8 8,13.8 2.2,8" {...common} /> : null}
      {shape === 3 ? <polygon points="8,2.5 13.8,13.3 2.2,13.3" {...common} /> : null}
      {shape === 4 ? (
        <polygon points="8,2 13.3,5 13.3,11 8,14 2.7,11 2.7,5" {...common} />
      ) : null}
      {shape === 5 ? (
        <polygon points="8,2.1 14.1,6.6 11.8,13.8 4.2,13.8 1.9,6.6" {...common} />
      ) : null}
    </svg>
  );
}

export function seriesColor(index: number): string {
  return seriesToken(index);
}

const STATUS_SHORT: Record<FieldStatus, string> = {
  verified: '',
  unconfirmed: '未确认',
  missing: '缺失',
  not_applicable: 'N/A',
};

function valueLabel(metric: ComparisonMetricRow, uid: number): string {
  const status = metric.statuses[String(uid)] ?? 'missing';
  if (status === 'missing') return '—';
  if (status === 'not_applicable') return 'N/A';
  const value = metric.values[String(uid)];
  if (value === null || value === undefined) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function statusAccent(status: FieldStatus): string {
  return status === 'unconfirmed' ? 'text-status-unconfirmed' : 'text-text-primary';
}

function positionOnAxis(value: number): string {
  const clamped = Math.min(AXIS_MAX, Math.max(AXIS_MIN, value));
  return `${((clamped - AXIS_MIN) / (AXIS_MAX - AXIS_MIN)) * 100}%`;
}

/**
 * Comparison-first presentation for the 52 raw attributes. Grouping, ordering
 * and every statistic (min/max/mean/rank/spread) come from player.compare; this
 * component only places the returned values on the 0–20 visual axis.
 */
export function AttributeGapMatrix({ result }: { result: ComparisonResult }) {
  const players = result.players;
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  // Keyboard focus wins over a stationary pointer. Scrolling a focused row into
  // view can move rows under the mouse; that must not replace the keyboard
  // reading the user asked for.
  const [hoveredKey, setHoveredKey] = useState<string>('passing');
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const inspectedKey = focusedKey ?? hoveredKey;

  const grouped = useMemo(() => {
    const byKey = new Map(result.metrics.map((metric) => [metric.key, metric]));
    return result.attribute_groups
      .map((group) => {
        const definition = ATTRIBUTE_GROUPS.find((candidate) => candidate.id === group.id);
        const metrics = group.metrics
          .map((key) => byKey.get(key))
          .filter((metric): metric is ComparisonMetricRow => Boolean(metric));
        return {
          id: group.id,
          label: definition?.label ?? group.id,
          description: definition?.description ?? '',
          metrics,
        };
      })
      .filter((section) => section.metrics.length > 0);
  }, [result.attribute_groups, result.metrics]);

  const inspected =
    result.metrics.find((metric) => metric.key === inspectedKey) ??
    result.metrics.find((metric) => metric.values[String(result.baseline_uid)] !== null) ??
    result.metrics[0];

  const toggle = (id: string) => {
    setCollapsed((current) => ({ ...current, [id]: !current[id] }));
  };

  const valueColumnWidth =
    players.length * VALUE_WIDTH + Math.max(0, players.length - 1) * VALUE_GAP;

  return (
    <section className="card p-5 lg:p-6" data-testid="compare-gap-matrix" aria-labelledby="gap-matrix-title">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h2 id="gap-matrix-title" className="text-16 font-semibold tracking-tight text-text-primary">
            属性差距矩阵
          </h2>
          <p className="mt-1.5 max-w-2xl text-12 leading-5 text-text-muted">
            每行是一项原始属性（0–20 分）。横条连接参与比较的最低与最高值，标记是各球员的读数；
            悬停或键盘聚焦某一行查看完整读数与统计。
          </p>
        </div>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5" aria-label="球员图例">
          {players.map((player, index) => (
            <li
              key={player.player_uid}
              className="inline-flex items-center gap-1.5 text-12 font-medium text-text-secondary"
            >
              <MarkerShape index={index} size={14} />
              <span className="max-w-[120px] truncate" title={player.name ?? '未命名球员'}>
                {player.name ?? '未命名球员'}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div
        className="mt-4 flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-1.5 rounded-panel border border-line-subtle bg-surface-2/70 px-4 py-2.5"
        data-testid="gap-inspect"
        aria-live="polite"
      >
        {inspected ? (
          <>
            <span className="text-12 text-text-muted">
              当前检查{' '}
              <strong className="text-13 font-semibold text-text-primary">
                {attributeLabel(inspected.key)}
              </strong>
            </span>
            {players.map((player) => {
              const uid = player.player_uid;
              const status = inspected.statuses[String(uid)] ?? 'missing';
              const raw = inspected.values[String(uid)];
              const rank = inspected.ranks[String(uid)];
              return (
                <span
                  key={uid}
                  className="inline-flex items-center gap-1 text-12 text-text-secondary"
                  data-testid={`gap-inspect-${uid}`}
                  data-status={status}
                >
                  {player.name ?? '未命名球员'}:
                  <strong className={`font-semibold tabular-nums ${statusAccent(status)}`}>
                    {raw === null || raw === undefined ? '—' : valueLabel(inspected, uid)}
                  </strong>
                  {status !== 'verified' ? (
                    <span className="text-status-unconfirmed">（{STATUS_META[status].short}）</span>
                  ) : null}
                  {rank !== undefined && raw !== null ? (
                    <span className="text-text-muted">#{rank}</span>
                  ) : null}
                </span>
              );
            })}
            <span className="text-12 tabular-nums text-text-muted">
              最小 {inspected.min_value ?? '—'} · 最大 {inspected.max_value ?? '—'} · 均值{' '}
              {inspected.mean === null || inspected.mean === undefined
                ? '—'
                : inspected.mean.toFixed(2)}{' '}
              · 差距 {inspected.spread ?? '—'}（后端计算）
            </span>
          </>
        ) : (
          <span className="text-12 text-text-muted">暂无可检查的属性。</span>
        )}
      </div>

      <div
        className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-11 text-text-muted"
        aria-label="标记图例"
      >
        <span className="inline-flex items-center gap-1.5">
          <MarkerShape index={0} /> 实心标记 = 已验证
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MarkerShape index={0} hollow /> 虚线空心 = 未确认（unconfirmed）
        </span>
        <span>— 缺失或 N/A：不画在轴上，也不参与最小/最大/均值/差距/排名</span>
      </div>

      <div
        className="mt-4 flex items-center gap-4 border-b border-line-subtle pb-2 text-11 text-text-muted"
        aria-hidden="true"
      >
        <span className="shrink-0" style={{ width: LABEL_WIDTH }}>
          属性
        </span>
        <span className="flex min-w-[120px] flex-1 justify-between px-1">
          {AXIS_TICKS.map((tick) => (
            <span key={tick} className="tabular-nums">
              {tick}
            </span>
          ))}
        </span>
        <span className="flex shrink-0 justify-end" style={{ width: valueColumnWidth, gap: VALUE_GAP }}>
          {players.map((player) => (
            <span
              key={player.player_uid}
              className="block truncate text-right font-medium"
              style={{ width: VALUE_WIDTH }}
            >
              {player.name ?? '—'}
            </span>
          ))}
        </span>
      </div>

      <div
        className="scrollbar-thin max-h-[600px] overflow-y-auto overscroll-contain pr-1"
        data-testid="gap-scroll-area"
      >
        {grouped.map((group) => {
          const open = !collapsed[group.id];
          return (
            <div key={group.id} className="border-b border-line-subtle last:border-b-0">
              <button
                type="button"
                className="group flex w-full items-center gap-2 rounded-control px-1.5 py-2.5 text-left transition-colors duration-150 hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                aria-expanded={open}
                aria-controls={`gap-group-${group.id}`}
                aria-label={`${group.label}属性，${group.metrics.length} 项`}
                data-testid={`gap-group-toggle-${group.id}`}
                onClick={() => toggle(group.id)}
              >
                <span
                  className={`inline-block w-3 text-13 text-text-muted transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
                  aria-hidden="true"
                >
                  ›
                </span>
                <span className="text-14 font-semibold text-text-primary">{group.label}</span>
                <span className="text-11 tabular-nums text-text-muted">{group.metrics.length} 项</span>
                <span className="hidden text-11 text-text-muted sm:inline">{group.description}</span>
              </button>
              {open ? (
                <div id={`gap-group-${group.id}`} data-testid={`gap-group-rows-${group.id}`}>
                  {group.metrics.map((metric) => {
                    const validValues = players
                      .filter((player) => {
                        const status = metric.statuses[String(player.player_uid)] ?? 'missing';
                        return status === 'verified' || status === 'unconfirmed';
                      })
                      .map((player) => metric.values[String(player.player_uid)])
                      .filter((value): value is number => value !== null && value !== undefined);
                    const min = metric.min_value;
                    const max = metric.max_value;
                    const span =
                      min !== null &&
                      min !== undefined &&
                      max !== null &&
                      max !== undefined &&
                      max > min
                        ? `${((max - min) / (AXIS_MAX - AXIS_MIN)) * 100}%`
                        : null;
                    return (
                      <div
                        key={metric.key}
                        tabIndex={0}
                        role="group"
                        aria-label={`${attributeLabel(metric.key)}，${players
                          .map(
                            (player) =>
                              `${player.name ?? '球员'} ${valueLabel(metric, player.player_uid)} ${
                                STATUS_META[metric.statuses[String(player.player_uid)] ?? 'missing'].short
                              }`,
                          )
                          .join('；')}`}
                        className={`grid cursor-default items-center gap-4 rounded-control px-1.5 py-2 transition-colors duration-150 hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                          inspected?.key === metric.key ? 'bg-surface-2' : ''
                        }`}
                        style={{
                          gridTemplateColumns: `${LABEL_WIDTH}px minmax(120px, 1fr) ${valueColumnWidth}px`,
                        }}
                        data-testid={`gap-row-${metric.key}`}
                        data-gap-row={metric.key}
                        onMouseEnter={() => setHoveredKey(metric.key)}
                        onFocus={() => setFocusedKey(metric.key)}
                        onBlur={() => setFocusedKey((current) => (current === metric.key ? null : current))}
                      >
                        <span
                          className="truncate text-12 font-medium text-text-secondary"
                          title={attributeLabel(metric.key)}
                        >
                          {attributeLabel(metric.key)}
                        </span>
                        <span className="relative block h-7" data-testid={`gap-plot-${metric.key}`}>
                          <span
                            className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line-strong"
                            aria-hidden="true"
                          />
                          {AXIS_TICKS.slice(1, -1).map((tick) => (
                            <span
                              key={tick}
                              className="absolute inset-y-1.5 w-px bg-line-subtle"
                              style={{ left: positionOnAxis(tick) }}
                              aria-hidden="true"
                            />
                          ))}
                          {span !== null && min !== null && min !== undefined ? (
                            <span
                              className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-accent/25"
                              style={
                                {
                                  left: positionOnAxis(min),
                                  width: span,
                                } as CSSProperties
                              }
                              aria-hidden="true"
                              data-testid={`gap-range-${metric.key}`}
                            />
                          ) : null}
                          {players.map((player, index) => {
                            const uid = player.player_uid;
                            const value = metric.values[String(uid)];
                            const status = metric.statuses[String(uid)] ?? 'missing';
                            if (
                              value === null ||
                              value === undefined ||
                              status === 'missing' ||
                              status === 'not_applicable'
                            ) {
                              return null;
                            }
                            const hollow = status === 'unconfirmed';
                            return (
                              <span
                                key={uid}
                                className="absolute top-1/2 inline-flex -translate-x-1/2 -translate-y-1/2"
                                style={{ left: positionOnAxis(value) }}
                                data-testid={`gap-marker-${metric.key}-${uid}`}
                                data-status={status}
                                data-value={value}
                                title={`${player.name ?? '球员'} · ${attributeLabel(metric.key)} ${value} · ${STATUS_META[status].label}`}
                              >
                                <MarkerShape index={index} hollow={hollow} size={15} />
                              </span>
                            );
                          })}
                          {validValues.length === 0 ? (
                            <span className="absolute inset-0 flex items-center justify-center text-11 text-text-muted">
                              无可用读数
                            </span>
                          ) : null}
                        </span>
                        <span className="flex shrink-0 justify-end" style={{ gap: VALUE_GAP }}>
                          {players.map((player) => {
                            const uid = player.player_uid;
                            const status = metric.statuses[String(uid)] ?? 'missing';
                            return (
                              <span
                                key={uid}
                                className="flex flex-col items-end leading-tight"
                                style={{ width: VALUE_WIDTH }}
                                data-testid={`gap-value-${metric.key}-${uid}`}
                                data-status={status}
                              >
                                <span
                                  className={`text-12 font-semibold tabular-nums ${statusAccent(status)}`}
                                >
                                  {status === 'not_applicable' ? 'N/A' : valueLabel(metric, uid)}
                                </span>
                                {status !== 'verified' ? (
                                  <span
                                    className={`text-10 ${
                                      status === 'unconfirmed'
                                        ? 'text-status-unconfirmed underline decoration-dotted underline-offset-2'
                                        : 'text-text-muted'
                                    }`}
                                  >
                                    {STATUS_SHORT[status]}
                                  </span>
                                ) : null}
                              </span>
                            );
                          })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
