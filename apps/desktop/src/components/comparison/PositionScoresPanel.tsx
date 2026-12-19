import { POSITION_LABELS, attributeLabel } from '@shared/labels';
import type { PositionFitScore } from '@shared/types';
import { StatusBadge } from '../ui';

const STATUS_NOTE = {
  verified: '由已验证属性计算',
  unconfirmed: '含未确认属性，分数为暂定值',
  missing: '无法计算（必需属性缺失或不适用）',
  not_applicable: '不适用',
} as const;

/**
 * Renders the backend's editorial positional-fit estimates. These are weighted
 * means of actual attributes, not the game's positional familiarity ratings.
 */
export function PositionScoresPanel({
  scores,
  playerName,
}: {
  scores?: PositionFitScore[];
  playerName?: string | null;
}) {
  if (!scores || scores.length === 0) return null;
  const verifiedCount = scores.filter((score) => score.status === 'verified').length;
  const unconfirmedCount = scores.filter((score) => score.status === 'unconfirmed').length;
  const missingCount = scores.filter((score) => score.score_0_20 === null).length;

  return (
    <section className="card p-5 lg:p-6" data-testid="position-scores" aria-labelledby="position-scores-title">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <h2 id="position-scores-title" className="text-16 font-semibold tracking-tight text-text-primary">
              位置评分
            </h2>
            {playerName ? (
              <span className="text-12 text-text-secondary">· {playerName}</span>
            ) : null}
          </div>
          <p className="mt-1.5 max-w-3xl text-11 leading-5 text-text-muted">
            按位置权重对原始属性加权平均（0–20 分，右侧为百分制）。这是 PitchLens
            的编辑性评分，不是官方评分，也与位置熟练度分开；缺失必需属性时不计算，含未确认属性时保留暂定分并标记。
          </p>
        </div>
        <div
          className="flex flex-wrap items-center gap-2 text-11 tabular-nums text-text-secondary"
          data-testid="position-scores-summary"
        >
          <span className="rounded-pill border border-line-subtle bg-surface-2 px-2.5 py-1">
            已验证 {verifiedCount}
          </span>
          <span className="rounded-pill border border-dashed border-status-unconfirmed px-2.5 py-1 text-status-unconfirmed">
            未确认 {unconfirmedCount}
          </span>
          <span className="rounded-pill border border-line-subtle px-2.5 py-1 text-text-muted">
            无法计算 {missingCount}
          </span>
        </div>
      </div>

      <div className="position-grid mt-4" data-testid="position-scores-grid">
        {scores.map((score) => {
          const calculable = score.score_0_20 !== null;
          return (
            <div
              key={score.code}
              className={`min-w-0 rounded-panel border bg-surface-2/55 px-3.5 py-3 ${
                score.status === 'unconfirmed'
                  ? 'border-dashed border-status-unconfirmed'
                  : score.status === 'missing'
                    ? 'border-dashed border-line-strong'
                    : 'border-line-subtle'
              }`}
              data-testid={`position-score-${score.code}`}
              data-status={score.status}
              title={`${score.description}\n${score.basis}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="rounded-chip bg-accent-subtle px-1.5 py-0.5 font-mono text-11 font-bold text-accent">
                    {score.code}
                  </span>
                  <span className="truncate text-11 font-medium text-text-secondary">
                    {POSITION_LABELS[score.code] ?? score.name}
                  </span>
                </div>
                {score.status !== 'verified' ? <StatusBadge status={score.status} compact /> : null}
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                {calculable ? (
                  <>
                    <span className="font-mono text-20 font-semibold leading-6 tabular-nums text-text-primary">
                      {score.score_0_20!.toFixed(1)}
                    </span>
                    <span className="text-11 text-text-muted">/ 20</span>
                    <span className="ml-auto text-11 tabular-nums text-text-muted">
                      {score.score_0_100!.toFixed(1)} / 100
                    </span>
                  </>
                ) : (
                  <span className="text-12 font-semibold text-text-secondary">无法计算</span>
                )}
              </div>
              <p
                className={`mt-1.5 text-10 leading-4 ${
                  score.status === 'unconfirmed' ? 'text-status-unconfirmed' : 'text-text-muted'
                }`}
              >
                {STATUS_NOTE[score.status]}
                {score.unconfirmed.length > 0 && calculable
                  ? `：${score.unconfirmed.map(attributeLabel).join('、')}`
                  : ''}
                {score.missing.length > 0 && !calculable
                  ? `：${score.missing.map(attributeLabel).join('、')}`
                  : ''}
              </p>
            </div>
          );
        })}
      </div>

      <details className="group mt-4 text-11 text-text-muted">
        <summary className="cursor-pointer list-none rounded-control py-1 font-medium text-text-secondary transition-colors duration-150 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          <span
            className="mr-1.5 inline-block transition-transform duration-150 group-open:rotate-90"
            aria-hidden="true"
          >
            ›
          </span>
          查看权重与基准来源
        </summary>
        <div className="mt-2.5 space-y-2.5 rounded-panel border border-line-subtle bg-surface-2/60 p-4">
          <p>
            权重来源：PitchLens 编辑部设定（非官方评分），所有位置均在同一 0–20 属性标度上直接加权，
            不做位置间换算，也不等同于游戏内的位置熟练度。
          </p>
          <p>
            计分口径：按下列权重对所需属性求加权平均；任一必需属性缺失时不计算，含未确认属性时给出暂定分并标记。
          </p>
          <ul className="grid gap-x-6 gap-y-2.5 md:grid-cols-2">
            {scores.map((score) => (
              <li key={score.code}>
                <span className="font-mono font-semibold text-text-primary">{score.code}</span>{' '}
                {POSITION_LABELS[score.code] ?? score.name}：
                {Object.entries(score.weights)
                  .sort((a, b) => b[1] - a[1])
                  .map(([key, weight]) => `${attributeLabel(key)} ${(weight * 100).toFixed(0)}%`)
                  .join('、')}
              </li>
            ))}
          </ul>
        </div>
      </details>
    </section>
  );
}
