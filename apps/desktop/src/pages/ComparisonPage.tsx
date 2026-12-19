import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ComparisonPreset,
  ComparisonResult,
  PlayerDetail,
  PlayerListItem,
} from '@shared/types';
import { api, errorMessage } from '../lib/api';
import { AlertIcon, InfoIcon, TrophyIcon, UserIcon } from '../components/icons';
import {
  EmptyState,
  ErrorPanel,
  Notice,
  PageHeader,
  PageLoading,
  Spinner,
  useToast,
} from '../components/ui';
import { AttributeMatrix } from '../components/comparison/AttributeMatrix';
import { AttributeGapMatrix } from '../components/comparison/AttributeGapMatrix';
import { PlayerPicker } from '../components/comparison/PlayerPicker';
import { PositionScoresPanel } from '../components/comparison/PositionScoresPanel';
import { PresetBar } from '../components/comparison/PresetBar';
import { RadarPanel } from '../components/comparison/RadarPanel';
import { RolePanel } from '../components/comparison/RolePanel';
import { SelectedPlayers } from '../components/comparison/SelectedPlayers';
import { WeightEditor } from '../components/comparison/WeightEditor';
import { WeightedScores } from '../components/comparison/WeightedScores';
import {
  defaultWeights,
  honestyRows,
  weightPayload,
  type WeightMap,
} from '../components/comparison/weights';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;
const COMPARE_DEBOUNCE_MS = 220;

function playerLabel(player: PlayerDetail): string {
  return player.name ?? `#${player.player_uid}`;
}

/**
 * Player comparison page. All numbers come from `player:compare` / `role:score`;
 * this component only arranges UI state. Missing values are never coerced to 0.
 */
export function ComparisonPage({
  importId,
  importStatus,
  onOpenPlayer,
}: {
  importId: string;
  importStatus: string;
  onOpenPlayer: (uid: number) => void;
}) {
  const toast = useToast();
  const [players, setPlayers] = useState<PlayerDetail[]>([]);
  const [replacingUid, setReplacingUid] = useState<number | null>(null);
  const [weights, setWeights] = useState<WeightMap>(defaultWeights);
  const [roleCode, setRoleCode] = useState<string | null>(null);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const playerUids = useMemo(() => players.map((player) => player.player_uid), [players]);
  const uidKey = useMemo(() => playerUids.join(','), [playerUids]);
  const baselineUid = playerUids[0] ?? null;
  const ready = importStatus === 'ready';

  const replacingPlayer = useMemo(
    () => players.find((player) => player.player_uid === replacingUid) ?? null,
    [players, replacingUid],
  );

  const addPlayer = useCallback(
    async (item: PlayerListItem) => {
      if (replacingUid === null && players.length >= MAX_PLAYERS) {
        toast.push('info', `最多同时比较 ${MAX_PLAYERS} 名球员，请先移除一位。`);
        return;
      }
      try {
        const detail = await api.player.get(item.player_uid, importId);
        setPlayers((current) => {
          const base =
            replacingUid === null
              ? current
              : current.filter((player) => player.player_uid !== replacingUid);
          if (base.some((player) => player.player_uid === detail.player_uid)) {
            toast.push('info', `${playerLabel(detail)} 已在比较列表中。`);
            return current;
          }
          return [...base, detail].slice(0, MAX_PLAYERS);
        });
        setReplacingUid(null);
        setDetailError(null);
      } catch (cause) {
        const message = errorMessage(cause);
        setDetailError(`无法加载球员 #${item.player_uid} 的详情：${message}`);
        toast.push('error', `加载球员详情失败：${message}`);
      }
    },
    [importId, players.length, replacingUid, toast],
  );

  const removePlayer = useCallback((uid: number) => {
    setPlayers((current) => current.filter((player) => player.player_uid !== uid));
    setReplacingUid((current) => (current === uid ? null : current));
  }, []);

  const handlePresetLoad = useCallback(
    async (preset: ComparisonPreset) => {
      setWeights(
        preset.weights && Object.keys(preset.weights).length > 0
          ? { ...defaultWeights(), ...preset.weights }
          : defaultWeights(),
      );
      if (preset.role_profile) setRoleCode(preset.role_profile);

      const targetUids = preset.player_uids.slice(0, MAX_PLAYERS);
      const details = await Promise.all(
        targetUids.map(async (uid) => {
          try {
            return await api.player.get(uid, importId);
          } catch {
            return null;
          }
        }),
      );
      const found = details.filter((detail): detail is PlayerDetail => detail !== null);
      const skipped = details.length - found.length;
      setPlayers(found);
      setReplacingUid(null);
      setDetailError(null);
      if (skipped > 0) {
        toast.push(
          'info',
          `方案「${preset.name}」中有 ${skipped} 名球员不在当前存档，已跳过（加载了 ${found.length} 人）。`,
        );
      } else {
        toast.push('success', `已加载比较方案「${preset.name}」`);
      }
    },
    [importId, toast],
  );

  useEffect(() => {
    if (playerUids.length < MIN_PLAYERS) {
      setResult(null);
      setCompareError(null);
      setComparing(false);
      return;
    }
    let cancelled = false;
    setComparing(true);
    const timer = window.setTimeout(() => {
      api.player
        .compare({ playerUids, importId, weights: weightPayload(weights) })
        .then((data) => {
          if (cancelled) return;
          setResult(data);
          setCompareError(null);
        })
        .catch((cause) => {
          if (cancelled) return;
          setResult(null);
          setCompareError(errorMessage(cause));
        })
        .finally(() => {
          if (!cancelled) setComparing(false);
        });
    }, COMPARE_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // weights is compared by object identity; WeightEditor always produces a new object.
  }, [uidKey, importId, weights]);

  const honest = useMemo(() => (result ? honestyRows(result) : []), [result]);
  const missingPlayers = honest.filter((row) => row.missingAttributes > 0);
  const unconfirmedPlayers = honest.filter((row) => row.unconfirmedAttributes > 0);
  const abilityIssues = honest.filter(
    (row) => row.caStatus !== 'verified' || row.paStatus !== 'verified',
  );

  const cardIncomplete = useMemo(
    () =>
      players.filter(
        (player) =>
          !player.ability.current?.value ||
          !player.ability.potential?.value ||
          player.nation.status === 'missing',
      ),
    [players],
  );

  if (!ready) {
    return (
      <div className="pt-6">
        <Notice tone="warn" title="存档尚未就绪">
          导入状态为「{importStatus}」，只有 ready 状态的存档可以比较球员。
        </Notice>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5" data-testid="comparison-page">
      <PageHeader
        eyebrow="球员对比 · Head to head"
        title="球员比较"
        description="并排比较 2–6 名球员：先看整体差异与加权评分，再逐项拆解属性、位置与角色适配。所有数值由后端计算。"
        actions={
          <div className="flex items-center gap-2 rounded-panel border border-line-subtle bg-surface-1 px-3.5 py-2 text-12 text-text-secondary">
            <UserIcon size={15} className="text-text-muted" />
            <span>
              已选 <span className="font-mono font-semibold text-text-primary">{players.length}</span> /{' '}
              {MAX_PLAYERS}
            </span>
            {comparing ? (
              <span className="inline-flex items-center gap-1.5 border-l border-line-subtle pl-2.5 text-11 text-text-muted">
                <Spinner size={12} className="text-accent" /> 计算中
              </span>
            ) : null}
          </div>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-[304px_minmax(0,1fr)]">
        <aside className="flex min-w-0 flex-col gap-4">
          <PlayerPicker
            importId={importId}
            selectedUids={playerUids}
            maxPlayers={MAX_PLAYERS}
            replacingLabel={replacingPlayer ? playerLabel(replacingPlayer) : null}
            onPick={(item) => void addPlayer(item)}
            disabled={players.length >= MAX_PLAYERS && replacingUid === null}
          />
          <WeightEditor weights={weights} onChange={setWeights} disabled={players.length === 0} />
          <PresetBar
            importId={importId}
            playerUids={playerUids}
            weights={weights}
            roleProfile={roleCode}
            onLoad={(preset) => void handlePresetLoad(preset)}
          />
        </aside>

        <section className="flex min-w-0 flex-col gap-4">
          {detailError ? (
            <ErrorPanel
              title="球员详情加载失败"
              message={detailError}
              compact
              testId="compare-detail-error"
              onRetry={() => setDetailError(null)}
            />
          ) : null}

          {players.length === 0 ? (
            <EmptyState
              icon={<TrophyIcon size={24} />}
              title="选择至少两名球员开始比较"
              description="在左侧搜索球员并添加；少于 2 人时不会发起比较请求。添加后这里会显示加权评分、属性差距矩阵、雷达图与位置/角色评分。"
            />
          ) : (
            <>
              <SelectedPlayers
                players={players}
                baselineUid={baselineUid}
                onRemove={removePlayer}
                onReplace={(uid) => setReplacingUid(uid)}
                onOpenPlayer={onOpenPlayer}
              />

              {players.length < MIN_PLAYERS ? (
                <Notice tone="info" title="还需要一名球员" action={<InfoIcon size={16} />}>
                  当前只有 {players.length} 名球员。添加第 2 名球员后才会生成加权评分、属性差异、雷达图与角色评分。
                </Notice>
              ) : null}

              {cardIncomplete.length > 0 ? (
                <Notice tone="warn" title="球员资料不完整" action={<AlertIcon size={16} />}>
                  <p data-testid="compare-detail-missing">
                    {cardIncomplete.map(playerLabel).join('、')} 的 CA/PA 或国籍缺失。卡片与比较结果中会显示为
                    missing / unconfirmed，不会用 0 代替。
                  </p>
                </Notice>
              ) : null}

              {compareError ? (
                <ErrorPanel
                  title="比较失败"
                  message={compareError}
                  testId="compare-error"
                  onRetry={() => setWeights((current) => ({ ...current }))}
                />
              ) : null}

              {comparing && !result ? (
                <PageLoading
                  variant="inline"
                  label={`正在比较 ${players.length} 名球员…`}
                  testId="comparison-loading"
                  className="px-1 py-4"
                />
              ) : null}

              {result && (missingPlayers.length > 0 || unconfirmedPlayers.length > 0 || abilityIssues.length > 0) ? (
                <div data-testid="compare-honesty">
                  <Notice tone="warn" title="数据完整性提示" action={<AlertIcon size={16} />}>
                    <ul className="list-disc space-y-1 pl-4">
                      {missingPlayers.length > 0 ? (
                        <li>
                          属性缺失：{missingPlayers
                            .map((row) => `${row.name}（缺 ${row.missingAttributes} 项）`)
                            .join('、')}
                          。缺失维度不会出现在雷达图中，在差距矩阵中留空，也不参与区间统计、角色评分与位置评分。
                        </li>
                      ) : null}
                      {unconfirmedPlayers.length > 0 ? (
                        <li>
                          未确认属性：{unconfirmedPlayers
                            .map((row) => `${row.name}（${row.unconfirmedAttributes} 项）`)
                            .join('、')}
                           。图表、属性值和差距矩阵中均以文字与虚线/空心标记标明未确认。
                        </li>
                      ) : null}
                      {abilityIssues.length > 0 ? (
                        <li>
                          CA/PA 未全部 verified：
                          {abilityIssues
                            .map((row) => `${row.name}（CA ${row.caStatus} / PA ${row.paStatus}）`)
                            .join('、')}
                          。
                        </li>
                      ) : null}
                    </ul>
                  </Notice>
                </div>
              ) : null}

              {result ? (
                <>
                  <WeightedScores result={result} />
                  <RadarPanel result={result} />
                  <AttributeGapMatrix result={result} />
                  <div className="grid gap-4 2xl:grid-cols-2">
                    <PositionScoresPanel
                      scores={result.position_scores?.[String(result.baseline_uid)]}
                      playerName={
                        players.find((player) => player.player_uid === result.baseline_uid)?.name ?? null
                      }
                    />
                    <RolePanel
                      importId={importId}
                      playerUids={playerUids}
                      roleCode={roleCode}
                      onRoleChange={setRoleCode}
                    />
                  </div>
                  <AttributeMatrix result={result} baselineUid={result.baseline_uid} />
                </>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
