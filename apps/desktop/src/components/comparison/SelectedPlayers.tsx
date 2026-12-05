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
      style={{ gridTemplateColumns: `repeat(${Math.min(players.length, 6)}, minmax(0, 1fr))` }}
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
            {isBaseline ? (
              <span className="absolute right-2 top-2 rounded bg-emerald-400/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-200">
                基准
              </span>
            ) : null}
            <div className="flex items-center gap-2 pr-10">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-[11px] font-bold text-muted">
                {initialsOf(player.name, player.player_uid)}
              </div>
              <div className="min-w-0">
                <button
                  type="button"
                  className="block max-w-full truncate text-left text-[13px] font-semibold text-ink hover:text-emerald-200"
                  onClick={() => onOpenPlayer?.(player.player_uid)}
                  data-testid={`compare-card-name-${player.player_uid}`}
                  title={player.name ?? undefined}
                >
                  {player.name ?? `#${player.player_uid}`}
                </button>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted">
                  <span>{player.age !== null ? `${player.age} 岁` : '年龄未知'}</span>
                  <span className="text-line">·</span>
                  <span className="truncate">{player.club.name ?? '无俱乐部'}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
              <span className="chip px-1.5 py-0.5 font-mono">
                {player.positions.primary_position?.value
                  ? String(player.positions.primary_position.value)
                  : '—'}
              </span>
              <span className="truncate">{player.nation.label}</span>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-line pt-2 font-mono text-[11px]">
              <span className="inline-flex items-center gap-1.5" data-testid={`compare-card-ca-${player.player_uid}`}>
                <span className="text-faint">CA</span>
                <FieldValue field={ca} />
              </span>
              <span className="inline-flex items-center gap-1.5" data-testid={`compare-card-pa-${player.player_uid}`}>
                <span className="text-faint">PA</span>
                <FieldValue field={pa} />
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <StatusBadge status={qualityStatus(player)} compact />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="btn btn-ghost h-6 px-1.5 text-[10px]"
                  onClick={() => onReplace(player.player_uid)}
                  data-testid={`compare-replace-${player.player_uid}`}
                  title="更换该球员"
                >
                  <RefreshIcon size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost h-6 px-1.5 text-[10px] text-rose-300 hover:text-rose-200"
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
        <div className="flex min-h-[132px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line/70 px-3 text-center text-[11px] text-faint">
          <UserIcon size={16} />
          <span>从左侧搜索继续添加</span>
        </div>
      ) : null}
    </div>
  );
}
