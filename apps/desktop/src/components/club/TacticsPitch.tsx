import { useEffect, useMemo } from 'react';
import type {
  FormationSlot,
  SquadPlayer,
  TacticsFormation,
  TacticsPhase,
  TacticsRole,
} from '@shared/types';
import { closenessLabel } from './format';
import { fitBreakdown } from '../../lib/myClub';
import { CloseIcon } from '../icons';

const SLOT_NAMES: Record<string, Record<string, string>> = {
  GK: { center: '门将' },
  FB: { left: '左后卫', right: '右后卫' },
  WB: { left: '左翼卫', right: '右翼卫' },
  CB: { left: '左中卫', center: '中卫', right: '右中卫' },
  DM: { left: '左后腰', center: '后腰', right: '右后腰' },
  CM: { left: '左中场', center: '中前卫', right: '右中场' },
  WM: { left: '左前卫', right: '右前卫' },
  WAM: { left: '左边锋', right: '右边锋' },
  AM: { left: '左前腰', center: '前腰', right: '右前腰' },
  ST: { left: '左前锋', center: '中锋', right: '右前锋' },
};

export function slotDisplayName(slot: FormationSlot): string {
  return SLOT_NAMES[slot.slot_group]?.[slot.side] ?? slot.slot_group_label;
}

export function slotPositionCode(slot: FormationSlot): string {
  if (slot.position === 'STC') return 'ST';
  if (slot.id === 'DCL' || slot.id === 'DCR') return 'DC';
  if (slot.id === 'DMCL' || slot.id === 'DMCR') return 'DM';
  if (slot.id === 'AMCL' || slot.id === 'AMCR') return slot.slot_group === 'WAM' ? slot.position : 'AMC';
  return slot.position;
}

function slotLeftPercent(slot: FormationSlot): number {
  return Math.min(88, Math.max(12, slot.x));
}

function slotTopPercent(slot: FormationSlot): number {
  return Math.min(90, Math.max(12, slot.y));
}

export function PitchMarkings() {
  return (
    <>
      <div className="pitch-marking" style={{ inset: '2.5% 4%' }} />
      <div
        className="pitch-marking"
        style={{ left: '4%', right: '4%', top: '50%', borderWidth: 0, borderTopWidth: 1.5 }}
      />
      <div
        className="pitch-marking"
        style={{
          left: '50%',
          top: '50%',
          width: '23%',
          aspectRatio: '1',
          transform: 'translate(-50%, -50%)',
          borderRadius: '999px',
        }}
      />
      <div
        className="pitch-marking"
        style={{ left: '20%', right: '20%', top: '2.5%', height: '15%', borderTopWidth: 0 }}
      />
      <div
        className="pitch-marking"
        style={{ left: '35%', right: '35%', top: '2.5%', height: '6%', borderTopWidth: 0 }}
      />
      <div
        className="pitch-marking"
        style={{ left: '20%', right: '20%', bottom: '2.5%', height: '15%', borderBottomWidth: 0 }}
      />
      <div
        className="pitch-marking"
        style={{ left: '35%', right: '35%', bottom: '2.5%', height: '6%', borderBottomWidth: 0 }}
      />
      <div
        className="pitch-marking"
        style={{ left: '50%', top: '15.5%', width: 4, height: 4, borderRadius: 99, background: 'var(--color-pitch-line-strong)', border: 0, transform: 'translate(-50%, -50%)' }}
      />
      <div
        className="pitch-marking"
        style={{ left: '50%', bottom: '15.5%', width: 4, height: 4, borderRadius: 99, background: 'var(--color-pitch-line-strong)', border: 0, transform: 'translate(-50%, 50%)' }}
      />
    </>
  );
}

export function MiniPitch({
  formation,
  className = '',
}: {
  formation: TacticsFormation;
  className?: string;
}) {
  return (
    <div className={`mini-pitch ${className}`} aria-hidden="true">
      <div
        className="pitch-marking"
        style={{ inset: '3% 4%', borderWidth: 1, borderRadius: 4 }}
      />
      <div
        className="pitch-marking"
        style={{ left: '4%', right: '4%', top: '50%', borderWidth: 0, borderTopWidth: 1 }}
      />
      {formation.slots.map((slot) => (
        <span
          key={slot.id}
          className="mini-pitch__dot"
          data-line={slot.line}
          style={{ left: `${slotLeftPercent(slot)}%`, top: `${slotTopPercent(slot)}%` }}
        />
      ))}
    </div>
  );
}

export function TacticsPitch({
  formation,
  lineup,
  playersByUid,
  rolesByKey,
  phase,
  selectedSlotId,
  onSelectSlot,
}: {
  formation: TacticsFormation;
  lineup: Record<string, { playerUid: number | null; ipRole: string; oopRole: string }>;
  playersByUid: Map<number, SquadPlayer>;
  rolesByKey: Map<string, TacticsRole>;
  phase: TacticsPhase;
  selectedSlotId: string | null;
  onSelectSlot: (slotId: string) => void;
}) {
  return (
    <div className="pitch-surface" data-testid="tactics-pitch" data-formation={formation.id}>
      <PitchMarkings />
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 select-none text-center"
        aria-hidden="true"
      >
        <div className="font-mono text-28 font-black leading-none tracking-tighter text-[color:var(--color-pitch-ink)] opacity-[0.07]">
          {formation.name.split(' ')[0]}
        </div>
        <div className="mt-1 text-10 font-bold uppercase tracking-[0.28em] text-[color:var(--color-pitch-ink)] opacity-[0.1]">
          {phase === 'in_possession' ? 'IN POSSESSION' : 'OUT OF POSSESSION'}
        </div>
      </div>
      {formation.slots.map((slot) => {
        const plan = lineup[slot.id];
        const player =
          plan && plan.playerUid !== null ? playersByUid.get(plan.playerUid) : undefined;
        const roleKey =
          phase === 'in_possession' ? plan?.ipRole ?? slot.default_ip_role : plan?.oopRole ?? slot.default_oop_role;
        const role = rolesByKey.get(roleKey);
        const fit = player && plan ? fitBreakdown(player, slot, plan.ipRole, plan.oopRole) : null;
        const selected = selectedSlotId === slot.id;
        const name = slotDisplayName(slot);
        const roleLabel = role?.short_zh ?? '—';
        const aria = player
          ? `${name}，${player.name ?? '未知球员'}，${phase === 'in_possession' ? '有球职责' : '无球职责'} ${role?.name_zh ?? roleLabel}${fit?.combined != null ? `，综合契合 ${fit.combined.toFixed(1)}` : ''}`
          : `${name}，空位，点击选择球员`;
        return (
          <button
            key={slot.id}
            type="button"
            className="pitch-slot"
            style={{ left: `${slotLeftPercent(slot)}%`, top: `${slotTopPercent(slot)}%` }}
            data-testid={`pitch-slot-${slot.id}`}
            data-slot-id={slot.id}
            data-selected={selected}
            data-empty={!player}
            data-player-uid={player?.player_uid}
            aria-pressed={selected}
            aria-label={aria}
            onClick={() => onSelectSlot(slot.id)}
          >
            <span className="flex w-full items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold leading-none tracking-wide text-[color:var(--color-pitch-muted)]">
                <span className="rounded-[3px] bg-[color:color-mix(in_srgb,var(--color-pitch-ink)_12%,transparent)] px-1 py-0.5 text-[color:var(--color-pitch-ink)]">
                  {slotPositionCode(slot)}
                </span>
                <span className="truncate">{name}</span>
              </span>
              {player && fit?.combined != null ? (
                <span
                  className="shrink-0 font-mono text-[11px] font-bold leading-none tabular-nums text-[color:var(--color-pitch-accent)]"
                  title={`综合契合 ${fit.combined.toFixed(1)} / 20 · 位置 ${fit.position?.toFixed(1) ?? '—'} · 有球 ${fit.ip?.toFixed(1) ?? '—'} · 无球 ${fit.oop?.toFixed(1) ?? '—'}`}
                >
                  {fit.combined.toFixed(1)}
                </span>
              ) : (
                <span
                  className="shrink-0 font-mono text-[12px] font-bold leading-none text-[color:var(--color-pitch-muted)]"
                  aria-hidden="true"
                >
                  +
                </span>
              )}
            </span>
            <span
              className={`block w-full truncate text-[12px] font-semibold leading-4 ${
                player
                  ? 'text-[color:var(--color-pitch-ink)]'
                  : 'text-[color:var(--color-pitch-muted)]'
              }`}
              title={player?.name ?? '空位'}
            >
              {player?.name ?? '空位'}
            </span>
            <span className="flex w-full items-center justify-between gap-1">
              <span
                className="truncate text-[10px] font-medium leading-3 text-[color:var(--color-pitch-muted)]"
                title={role ? `${role.name_zh} · ${role.name}` : roleLabel}
              >
                {player ? roleLabel : '点击安排'}
              </span>
              {player && fit?.combined != null ? (
                <span className="shrink-0 text-[9px] font-semibold leading-3 text-[color:var(--color-pitch-accent)]">
                  {closenessLabel(fit.combined)}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function FormationLibrary({
  open,
  catalogFormations,
  currentId,
  onSelect,
  onClose,
}: {
  open: boolean;
  catalogFormations: TacticsFormation[];
  currentId: string;
  onSelect: (formationId: string) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const groups = useMemo(
    () => [
      {
        family: 'fm26' as const,
        label: 'FM26/27 预设阵型',
        note: '12 套可在比赛战术界面直接选择的预设形态，坐标为 FM26 阵型索引原始站位。',
      },
      {
        family: 'classic' as const,
        label: '经典与扩展阵型',
        note: '18 套经典与社区常用形态，用于对比同一批球员在不同结构下的适配度。',
      },
    ],
    [],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[var(--color-overlay)] p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="card flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden shadow-pop"
        role="dialog"
        aria-modal="true"
        aria-label="阵型库"
        data-testid="formation-library"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line-subtle px-6 py-5">
          <div>
            <h2 className="text-17 font-bold tracking-tight text-text-primary">阵型库</h2>
            <p className="mt-1 text-11 leading-5 text-text-secondary">
              选择阵型会保留仍能落位的球员，并把不再适用的职责恢复为该位置默认值。
            </p>
          </div>
          <button
            type="button"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line-subtle bg-surface-1 text-text-secondary transition-colors hover:border-line-strong hover:text-text-primary"
            onClick={onClose}
            aria-label="关闭阵型库"
            data-testid="formation-library-close"
          >
            <CloseIcon size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {groups.map((group) => {
            const formations = catalogFormations.filter((item) => item.family === group.family);
            return (
              <section key={group.family} className="mb-7 last:mb-1">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-14 font-bold text-text-primary">
                    {group.label}
                    <span className="ml-2 font-mono text-11 font-semibold text-text-muted">
                      {formations.length}
                    </span>
                  </h3>
                  <p className="max-w-xl text-10 leading-4 text-text-muted">{group.note}</p>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {formations.map((formation) => {
                    const selected = formation.id === currentId;
                    return (
                      <button
                        key={formation.id}
                        type="button"
                        onClick={() => onSelect(formation.id)}
                        data-testid={`formation-option-${formation.id}`}
                        data-selected={selected}
                        aria-pressed={selected}
                        className={`flex items-stretch gap-3 rounded-panel border p-2.5 text-left transition-colors ${
                          selected
                            ? 'border-accent bg-accent-subtle'
                            : 'border-line-subtle bg-surface-2/50 hover:border-line-strong hover:bg-surface-2'
                        }`}
                      >
                        <MiniPitch formation={formation} className="w-[70px] shrink-0" />
                        <span className="flex min-w-0 flex-1 flex-col justify-center py-0.5">
                          <span className="text-13 font-bold leading-5 text-text-primary">
                            {formation.name}
                          </span>
                          <span className="mt-0.5 text-10 font-semibold text-text-muted">
                            {formation.subtitle}
                          </span>
                          <span className="mt-1.5 line-clamp-2 text-10 leading-4 text-text-secondary">
                            {formation.description}
                          </span>
                          {selected ? (
                            <span className="mt-1.5 text-10 font-semibold text-accent">当前阵型</span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
