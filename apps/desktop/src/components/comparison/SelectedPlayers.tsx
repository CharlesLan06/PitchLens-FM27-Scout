import { FieldValue, StatusBadge } from '../ui';
import { CloseIcon, RefreshIcon, UserIcon } from '../icons';
import { MarkerShape } from './AttributeGapMatrix';
import type { FieldStatus, FieldValue as FieldValueType, PlayerDetail } from '@shared/types';
import { positionLabel } from '@shared/labels';

const MISSING_FIELD: FieldValueType = { value: null, status: 'missing', note: null };

function initialsOf(name: string | null, uid: number): string {
  if (!name) return `#${uid}`.slice(0, 2).toUpperCase();
  const trimmed = name.trim();
  return trimmed.slice(0, 2).toUpperCase();
}

function qualityStatus(player: PlayerDetail): FieldStatus {
  const quality = player.data_quality as { snapshot_status?: FieldStatus };
  return quality?.snapshot_status ?? 'unconfirmed';
}

/**
 * Cards for the current selection. Values are whatever `player:get` returned —
 * missing fields render as `—`, never as a fake number. Each card carries the
 * same marker shape/colour used in the gap matrix so players are easy to track.
 */
export function SelectedPlayers({
  players,
  baselineUid,
  onRemove,
  onReplace,
  onOpenPlayer,
}: {
  players: PlayerDetail[];
  baselineUid: number | null;
  onRemove: (uid: number) => void;
  onReplace: (uid: number) => void;
  onOpenPlayer?: (uid: number) => void;
}) {
  if (players.length === 0) return null;
  return (
    <div
      className="grid gap-3"
      style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(176px, 1fr))' }}
      data-testid="compare-selected-cards"
    >
      {players.map((player, index) => {
        const ca = player.ability.current ?? MISSING_FIELD;
        const pa = player.ability.potential ?? MISSING_FIELD;
        const isBaseline = baselineUid === player.player_uid;
        const primaryPosition = player.positions.primary_position?.value
          ? String(player.positions.primary_position.value)
          : null;
        return (
          <article
            key={player.player_uid}
            className={`card relative flex flex-col gap-2.5 p-3.5 ${
              isBaseline ? 'ring-1 ring-accent/50' : ''
            }`}
            data-testid={`compare-card-${player.player_uid}`}
          >
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-subtle bg-surface-2 text-10 font-bold text-text-secondary">
                {initialsOf(player.name, player.player_uid)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-1.5">
                  <MarkerShape index={index} size={13} />
                  <button
                    type="button"
                    className="line-clamp-2 block min-w-0 flex-1 text-left text-13 font-semibold leading-4 text-text-primary hover:text-accent"
                    onClick={() => onOpenPlayer?.(player.player_uid)}
                    data-testid={`compare-card-name-${player.player_uid}`}
                    title={player.name ?? undefined}
                  >
                    {player.name ?? `#${player.player_uid}`}
                  </button>
                </div>
                <div className="mt-1 truncate pl-[19px] text-11 text-text-muted">
                  {player.age !== null ? `${player.age} 岁` : '年龄未知'} · {player.club.name ?? '无俱乐部'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-11 text-text-muted">
              <span className="chip shrink-0 px-1.5 py-0.5 font-mono">
                {primaryPosition ?? '—'}
              </span>
              <span className="truncate">
                {primaryPosition ? `${positionLabel(primaryPosition)} · ` : ''}
                {player.nation.label}
              </span>
              {isBaseline ? (
                <span className="ml-auto shrink-0 rounded-chip bg-accent-subtle px-1.5 py-0.5 text-10 font-semibold text-accent">
                  基准
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-line-subtle pt-2.5">
              <span
                className="flex flex-col gap-0.5"
                data-testid={`compare-card-ca-${player.player_uid}`}
              >
                <span className="text-10 font-semibold uppercase tracking-[0.08em] text-text-muted">
                  CA 当前
                </span>
                <span className="font-mono text-15 font-semibold text-text-primary">
                  <FieldValue field={ca} />
                </span>
              </span>
              <span
                className="flex flex-col items-end gap-0.5"
                data-testid={`compare-card-pa-${player.player_uid}`}
              >
                <span className="text-10 font-semibold uppercase tracking-[0.08em] text-text-muted">
                  PA 潜力
                </span>
                <span className="font-mono text-15 font-semibold text-text-primary">
                  <FieldValue field={pa} />
                </span>
              </span>
            </div>

            <div className="flex items-center justify-between gap-1">
              <StatusBadge status={qualityStatus(player)} compact />
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  className="btn btn-ghost h-7 w-7 px-0"
                  onClick={() => onReplace(player.player_uid)}
                  data-testid={`compare-replace-${player.player_uid}`}
                  title="更换该球员"
                  aria-label={`更换 ${player.name ?? `#${player.player_uid}`}`}
                >
                  <RefreshIcon size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost h-7 w-7 px-0 text-danger hover:text-danger"
                  onClick={() => onRemove(player.player_uid)}
                  data-testid={`compare-remove-${player.player_uid}`}
                  title="移除该球员"
                  aria-label={`移除 ${player.name ?? `#${player.player_uid}`}`}
                >
                  <CloseIcon size={14} />
                </button>
              </div>
            </div>
          </article>
        );
      })}
      {players.length < 6 ? (
        <div className="flex min-h-[168px] flex-col items-center justify-center gap-1.5 rounded-panel border border-dashed border-line-strong/70 bg-surface-1/40 px-3 text-center text-11 text-text-muted">
          <UserIcon size={18} />
          <span>从左侧搜索继续添加</span>
        </div>
      ) : null}
    </div>
  );
}
