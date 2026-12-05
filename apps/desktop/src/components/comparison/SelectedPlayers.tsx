import { FieldValue, StatusBadge } from '../ui';
import { CloseIcon, RefreshIcon, UserIcon } from '../icons';
import type { FieldStatus, FieldValue as FieldValueType, PlayerDetail } from '@shared/types';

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
 * missing fields render as `—`, never as a fake number.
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
      className="grid gap-2"
      style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(148px, 1fr))' }}
      data-testid="compare-selected-cards"
    >
      {players.map((player) => {
        const ca = player.ability.current ?? MISSING_FIELD;
        const pa = player.ability.potential ?? MISSING_FIELD;
        const isBaseline = baselineUid === player.player_uid;
        return (
          <article
            key={player.player_uid}
            className={`card relative flex flex-col gap-2 p-3 ${
              isBaseline ? 'ring-1 ring-emerald-400/40' : ''
            }`}
            data-testid={`compare-card-${player.player_uid}`}
          >
            <div className="flex items-start gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-10 font-bold text-muted">
                {initialsOf(player.name, player.player_uid)}
              </div>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  className="line-clamp-2 block w-full text-left text-13 font-semibold leading-4 text-ink hover:text-emerald-200"
                  onClick={() => onOpenPlayer?.(player.player_uid)}
                  data-testid={`compare-card-name-${player.player_uid}`}
                  title={player.name ?? undefined}
                >
                  {player.name ?? `#${player.player_uid}`}
                </button>
                <div className="mt-0.5 truncate text-10 text-muted">
                  {player.age !== null ? `${player.age} 岁` : '年龄未知'} · {player.club.name ?? '无俱乐部'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-10 text-muted">
              <span className="chip shrink-0 px-1.5 py-0.5 font-mono">
                {player.positions.primary_position?.value
                  ? String(player.positions.primary_position.value)
                  : '—'}
              </span>
              <span className="truncate">{player.nation.label}</span>
              {isBaseline ? (
                <span className="ml-auto shrink-0 rounded bg-emerald-400/15 px-1.5 py-0.5 text-9 font-semibold text-emerald-200">
                  基准
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-1 border-t border-line pt-2 font-mono text-10">
              <span
                className="inline-flex items-center gap-1 whitespace-nowrap"
                data-testid={`compare-card-ca-${player.player_uid}`}
              >
                <span className="text-faint">CA</span>
                <FieldValue field={ca} />
              </span>
              <span
                className="inline-flex items-center justify-end gap-1 whitespace-nowrap"
                data-testid={`compare-card-pa-${player.player_uid}`}
              >
                <span className="text-faint">PA</span>
                <FieldValue field={pa} />
              </span>
            </div>

            <div className="flex items-center justify-between gap-1">
              <StatusBadge status={qualityStatus(player)} compact />
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  className="btn btn-ghost h-6 px-1.5 text-10"
                  onClick={() => onReplace(player.player_uid)}
                  data-testid={`compare-replace-${player.player_uid}`}
                  title="更换该球员"
                >
                  <RefreshIcon size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost h-6 px-1.5 text-10 text-rose-300 hover:text-rose-200"
                  onClick={() => onRemove(player.player_uid)}
                  data-testid={`compare-remove-${player.player_uid}`}
                  title="移除该球员"
                >
                  <CloseIcon size={13} />
                </button>
              </div>
            </div>
          </article>
        );
      })}
      {players.length < 6 ? (
        <div className="flex min-h-[132px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line/70 px-3 text-center text-11 text-faint">
          <UserIcon size={16} />
          <span>从左侧搜索继续添加</span>
        </div>
      ) : null}
    </div>
  );
}
