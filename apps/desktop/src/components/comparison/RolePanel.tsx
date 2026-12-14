import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { EChart } from '../charts/EChart';
import { CHART_COLORS, useChartTokens } from '../charts/echartsSetup';
import { EmptyState, ErrorPanel, Spinner } from '../ui';
import { TrophyIcon } from '../icons';
import type { RoleListResponse, RoleScoreResult } from '@shared/types';

/**
 * Role adaptation scores, computed by the backend (`role:score`). A player whose
 * profile attributes are incomplete is reported as such and gets no bar — the
 * page never shows a plausible-looking score built on assumed values.
 */
export function RolePanel({
  importId,
  playerUids,
  roleCode,
  onRoleChange,
}: {
  importId: string;
  playerUids: number[];
  roleCode: string | null;
  onRoleChange: (code: string) => void;
}) {
  const [roles, setRoles] = useState<RoleListResponse['profiles']>([]);
  const [result, setResult] = useState<RoleScoreResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const tokens = useChartTokens();

  useEffect(() => {
    let cancelled = false;
    api.role
      .list()
      .then((data) => {
        if (cancelled) return;
        setRoles(data.profiles);
        const firstRole = data.profiles[0];
        if (!roleCode && firstRole) onRoleChange(firstRole.code);
      })
      .catch((cause) => {
        if (!cancelled) setError(errorMessage(cause));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const uidKey = useMemo(() => playerUids.join(','), [playerUids]);

  const load = useCallback(async () => {
    if (!roleCode || playerUids.length === 0) {
      setResult(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.role.score({ playerUids, roleCode, importId });
      setResult(data);
    } catch (cause) {
      setError(errorMessage(cause));
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [importId, playerUids, roleCode]);

  useEffect(() => {
    void load();
  }, [load, reloadToken, uidKey]);

  const option = useMemo(() => {
    if (!result) return null;
    const names = result.scores.map((score) => score.name ?? `#${score.player_uid}`);
    return {
      backgroundColor: 'transparent',
      color: [...CHART_COLORS],
      grid: { left: 44, right: 16, top: 16, bottom: 40 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: tokens.tooltipBg,
        borderColor: tokens.tooltipBorder,
        textStyle: { color: tokens.ink, fontSize: 11 },
        formatter: (params: Array<{ dataIndex: number; value: number | null }>) => {
          const first = params[0];
          if (!first) return '';
          const score = result.scores[first.dataIndex];
          if (!score) return '';
          const displayName = score.name ?? `#${score.player_uid}`;
          if (score.score_0_100 === null) {
            return `${displayName}<br/>数据不完整：该角色所需属性缺失，无法给出可信分数`;
          }
          const low20 = score.score_0_20 === null ? '—' : score.score_0_20.toFixed(1);
          return [
            displayName,
            `角色分：${score.score_0_100.toFixed(1)} / 100（${low20} / 20）`,
            `覆盖度：${Math.round(score.coverage * 100)}%`,
            score.missing.length > 0 ? `缺失属性：${score.missing.length} 项` : '',
          ]
            .filter(Boolean)
            .join('<br/>');
        },
      },
      xAxis: {
        type: 'category',
        data: names,
        axisLabel: { color: tokens.muted, fontSize: 10, interval: 0, width: 90, overflow: 'truncate' },
        axisLine: { lineStyle: { color: tokens.line } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        max: 100,
        min: 0,
        axisLabel: { color: tokens.muted, fontSize: 9 },
        splitLine: { lineStyle: { color: tokens.line } },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 42,
          data: result.scores.map((score) => ({
            value: score.score_0_100,
            itemStyle:
              score.score_0_100 === null
                ? undefined
                : {
                    color:
                      score.coverage >= 1
                        ? tokens.scoreFull
                        : score.coverage >= 0.8
                          ? tokens.scorePartial
                          : tokens.scoreLow,
                    borderRadius: [4, 4, 0, 0],
                  },
          })),
          label: {
            show: true,
            position: 'top',
            color: tokens.ink,
            fontSize: 10,
            formatter: (params: { value: number | null }) =>
              params.value === null ? '数据不完整' : String(Math.round(params.value)),
          },
        },
      ],
      animationDuration: 240,
    };
  }, [result, tokens]);

  const currentRole = roles.find((role) => role.code === roleCode) ?? null;

  return (
    <section className="card" data-testid="compare-role-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-2">
          <TrophyIcon size={14} className="text-muted" />
          <h2 className="text-12 font-semibold text-ink">角色适配评分</h2>
          {loading ? <Spinner size={12} /> : null}
        </div>
        <div className="flex items-center gap-2">
          <select
            className="select h-7 text-11"
            value={roleCode ?? ''}
            onChange={(event) => onRoleChange(event.target.value)}
            data-testid="compare-role-select"
            aria-label="选择角色"
          >
            {roles.length === 0 ? <option value="">加载中…</option> : null}
            {roles.map((role) => (
              <option key={role.code} value={role.code}>
                {role.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-ghost h-7 px-2 text-11"
            onClick={() => setReloadToken((value) => value + 1)}
            data-testid="compare-role-refresh"
          >
            重新评分
          </button>
        </div>
      </div>

      {currentRole ? (
        <p className="px-4 pt-2 text-10 text-faint">
          {currentRole.description}
          <span className="ml-2 font-mono">
            {Object.entries(currentRole.weights)
              .slice(0, 4)
              .map(([key, weight]) => `${key}×${weight}`)
              .join(' · ')}
            {Object.keys(currentRole.weights).length > 4 ? ' …' : ''}
          </span>
        </p>
      ) : null}

      {error ? (
        <div className="p-4">
          <ErrorPanel message={error} onRetry={() => setReloadToken((value) => value + 1)} />
        </div>
      ) : null}

      {!error && result && option ? (
        <>
          <EChart
            option={option}
            height={Math.max(220, 120 + result.scores.length * 8)}
            testId="compare-role-chart"
            ariaLabel="角色适配评分柱状图"
          />
          <ul className="grid gap-1 border-t border-line px-4 py-2">
            {result.scores.map((score) => {
              const unscored = score.score_0_100 === null;
              const partial = !unscored && score.missing.length > 0;
              return (
                <li
                  key={score.player_uid}
                  className="flex items-center justify-between gap-2 text-10"
                  data-testid={`role-score-row-${score.player_uid}`}
                >
                  <span className="truncate text-muted">{score.name ?? `#${score.player_uid}`}</span>
                  <span className="flex items-center gap-2 font-mono">
                    <span className={unscored || partial ? 'text-warning' : 'text-ink'}>
                      {unscored ? '数据不完整' : `${score.score_0_100?.toFixed(1)} / 100`}
                    </span>
                    <span className="text-faint">覆盖 {Math.round(score.coverage * 100)}%</span>
                    {score.missing.length > 0 ? (
                      <span className="text-faint" title={score.missing.join(', ')}>
                        缺 {score.missing.length} 项
                      </span>
                    ) : null}
                    {unscored || partial ? (
                      <span
                        className="rounded bg-warning/[0.10] px-1 py-0.5 text-warning"
                        data-testid={`role-score-incomplete-${score.player_uid}`}
                      >
                        {unscored ? '不评分' : '数据不完整'}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {!error && result && result.scores.length === 0 ? (
        <EmptyState title="尚未选择球员" description="选择至少一名球员后生成角色适配评分。" />
      ) : null}

      <p className="border-t border-line px-4 py-2 text-10 leading-4 text-faint">
        评分由后端 <span className="font-mono">role:score</span> 计算：缺失属性不参与，覆盖度不足或全部缺失时返回「数据不完整」而不是 0 分。
      </p>
    </section>
  );
}
