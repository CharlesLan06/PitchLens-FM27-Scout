import type { ComparisonResult } from '@shared/types';
import { MarkerShape } from './AttributeGapMatrix';

/**
 * Surfaces the backend's weighted score (`result.scores`) for each compared
 * player. Without this panel the weight editor changes numbers the user never
 * sees. Missing attributes are excluded by the backend; coverage is shown so a
 * high score built on few attributes cannot be mistaken for a complete one.
 */
export function WeightedScores({ result }: { result: ComparisonResult }) {
  const rows = result.players.map((player, index) => {
    const score = result.scores?.[String(player.player_uid)];
    return { player, index, score };
  });
  if (rows.length === 0) return null;

  return (
    <section className="card p-5 lg:p-6" data-testid="compare-weighted-scores" aria-labelledby="weighted-scores-title">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id="weighted-scores-title" className="text-16 font-semibold tracking-tight text-text-primary">
            加权综合评分
          </h2>
          <p className="mt-1 text-11 leading-5 text-text-muted">
            按左侧「属性权重」把可用属性合成为 0–20 分（右侧为百分制）。等权时就是 52 项属性的平均值；
            缺失属性不参与，覆盖度告诉你这个分数依据了多少权重。
          </p>
        </div>
        <span className="rounded-chip border border-line-subtle bg-surface-2 px-2.5 py-1 text-10 font-semibold text-text-secondary">
          {result.weighting?.source === 'custom'
            ? '自定义权重'
            : result.weighting?.source === 'role_profile'
              ? '角色权重'
              : '等权计算'}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {rows.map(({ player, index, score }) => {
          const value = score?.score_0_20 ?? null;
          const coverage = Math.max(0, Math.min(1, score?.coverage ?? 0));
          const coveragePct = Math.round(coverage * 100);
          const missingCount = score?.missing?.length ?? 0;
          const tone =
            value === null
              ? 'text-text-muted'
              : coverage >= 1
                ? 'text-accent'
                : coverage >= 0.8
                  ? 'text-warning'
                  : 'text-danger';
          return (
            <div
              key={player.player_uid}
              className="rounded-panel border border-line-subtle bg-surface-2/55 px-4 py-3.5"
              data-testid={`weighted-score-${player.player_uid}`}
            >
              <div className="flex items-center gap-2">
                <MarkerShape index={index} size={14} />
                <span className="truncate text-12 font-semibold text-text-primary">
                  {player.name ?? `#${player.player_uid}`}
                </span>
                {index === 0 ? (
                  <span className="ml-auto shrink-0 rounded-chip bg-accent-subtle px-1.5 py-0.5 text-10 font-semibold text-accent">
                    基准
                  </span>
                ) : null}
              </div>

              <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                {value === null ? (
                  <span className="text-13 font-semibold text-text-secondary">无法计算</span>
                ) : (
                  <>
                    <span className={`font-mono text-24 font-semibold leading-7 tabular-nums ${tone}`}>
                      {value.toFixed(2)}
                    </span>
                    <span className="text-11 text-text-muted">/ 20</span>
                    {score && score.score_0_100 !== null ? (
                      <span className="ml-auto font-mono text-11 tabular-nums text-text-muted">
                        {score.score_0_100.toFixed(1)} / 100
                      </span>
                    ) : null}
                  </>
                )}
              </div>

              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-10 text-text-muted">
                  <span>权重覆盖度</span>
                  <span className="font-mono tabular-nums text-text-secondary">{coveragePct}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-pill bg-surface-1">
                  <div
                    className={`h-full rounded-pill ${
                      coveragePct >= 100 ? 'bg-accent' : coveragePct >= 80 ? 'bg-warning' : 'bg-danger'
                    }`}
                    style={{ width: `${coveragePct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-10 leading-4 text-text-muted">
                  {missingCount > 0 ? `有 ${missingCount} 项属性缺失，未计入此分数。` : '全部属性均有可用数值。'}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
