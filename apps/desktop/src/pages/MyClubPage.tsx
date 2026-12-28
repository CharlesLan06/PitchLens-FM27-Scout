import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  ClubSearchMatch,
  ClubSquadClub,
  ClubSquadResult,
  ImportStatus,
  SquadPlayer,
  TacticsCatalog,
  TacticsPhase,
  TacticsRole,
} from '@shared/types';
import { formatNumber, positionLabel } from '@shared/labels';
import { api, errorMessage } from '../lib/api';
import {
  autoPickLineup,
  candidateOrder,
  carryLineupToFormation,
  cloneLineup,
  createTacticSlot,
  defaultLineup,
  duplicateTacticSlotName,
  fitBreakdown,
  formationById,
  initialFormation,
  loadPersistedState,
  MAX_TACTIC_SLOT_NAME_LENGTH,
  MAX_TACTIC_SLOTS,
  nextTacticSlotId,
  nextTacticSlotName,
  restoreTacticSlots,
  savePersistedState,
  summariseLineup,
  type Lineup,
  type PersistedMyClubState,
  type SlotPlan,
  type TacticSlot,
} from '../lib/myClub';
import { CopyIcon, PlusIcon, SearchIcon, TrashIcon } from '../components/icons';
import { Alert, Button, EmptyState, ErrorPanel, PageHeader, Spinner, useToast } from '../components/ui';
import {
  FormationLibrary,
  MiniPitch,
  TacticsPitch,
  slotDisplayName,
  slotPositionCode,
} from '../components/club/TacticsPitch';
import { RoleReference } from '../components/club/RoleReference';
import { closenessLabel, formatFit, formatSourceLabel } from '../components/club/format';

type SquadFilter = 'all' | 'goalkeeper' | 'defender' | 'midfielder' | 'attacker' | 'bench';

const POSITION_GROUP_ORDER: Record<string, number> = {
  goalkeeper: 0,
  defender: 1,
  midfielder: 2,
  attacker: 3,
  unknown: 4,
};

const SQUAD_FILTERS: Array<{ id: SquadFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'goalkeeper', label: '门将' },
  { id: 'defender', label: '后卫' },
  { id: 'midfielder', label: '中场' },
  { id: 'attacker', label: '前锋' },
  { id: 'bench', label: '未上场' },
];

const EMPTY_LINEUP: Lineup = {};
const DEFAULT_FORMATION_ID = 'fm26_4_2_3_1_dm_wide';

function playerInitial(name: string | null): string {
  return (name ?? '?').trim().slice(0, 1).toUpperCase() || '?';
}

function avgAge(players: SquadPlayer[]): number | null {
  const ages = players.map((player) => player.age).filter((age): age is number => age !== null);
  if (!ages.length) return null;
  return ages.reduce((sum, age) => sum + age, 0) / ages.length;
}

function badgeToneFit(score: number | null): string {
  if (score === null) return 'text-text-muted';
  if (score >= 16) return 'text-status-verified';
  if (score >= 13) return 'text-accent';
  if (score >= 10) return 'text-text-primary';
  return 'text-warning';
}

function FitMeter({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | null;
  hint?: string;
}) {
  const width = value === null ? 0 : Math.max(0, Math.min(100, (value / 20) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-10 font-semibold text-text-secondary">{label}</span>
        <span className="font-mono text-11 font-bold tabular-nums text-text-primary">
          {value === null ? '—' : `${value.toFixed(1)}`}
          <span className="text-10 font-medium text-text-muted"> / 20</span>
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${width}%` }}
          aria-hidden="true"
        />
      </div>
      {hint ? <div className="mt-0.5 text-10 text-text-muted">{hint}</div> : null}
    </div>
  );
}

function SquadPlayerAvatar({ name, size = 'md' }: { name: string | null; size?: 'sm' | 'md' }) {
  const dimension = size === 'sm' ? 'h-7 w-7 text-10' : 'h-9 w-9 text-12';
  return (
    <span
      className={`flex ${dimension} shrink-0 items-center justify-center rounded-full border border-line-subtle bg-accent-subtle font-bold text-accent`}
      aria-hidden="true"
    >
      {playerInitial(name)}
    </span>
  );
}

export function MyClubPage({
  importId,
  importStatus,
}: {
  importId: string;
  importStatus: ImportStatus;
}) {
  const { push: pushToast } = useToast();
  const [catalog, setCatalog] = useState<TacticsCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogReloadKey, setCatalogReloadKey] = useState(0);
  const [suggestions, setSuggestions] = useState<ClubSearchMatch[]>([]);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<ClubSearchMatch[] | null>(null);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [club, setClub] = useState<ClubSquadClub | null>(null);
  const [squad, setSquad] = useState<SquadPlayer[]>([]);
  const [squadWarnings, setSquadWarnings] = useState<string[]>([]);
  const [squadLoading, setSquadLoading] = useState(false);
  const [squadError, setSquadError] = useState<string | null>(null);
  const [pendingClubUid, setPendingClubUid] = useState<number | null>(null);

  const [slots, setSlots] = useState<TacticSlot[]>([]);
  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [formationLibraryOpen, setFormationLibraryOpen] = useState(false);
  const [inspectorSearch, setInspectorSearch] = useState('');
  const [squadFilter, setSquadFilter] = useState<SquadFilter>('all');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const bootRef = useRef(0);

  const loadClubData = useCallback(
    async (
      match: { club_uid: number; name: string; short_name: string | null },
      options: {
        cat: TacticsCatalog;
        persisted?: PersistedMyClubState | null;
        silentError?: boolean;
      },
    ): Promise<boolean> => {
      setPendingClubUid(match.club_uid);
      setSquadError(null);
      try {
        const result: ClubSquadResult = await api.club.squad({
          importId,
          clubUid: match.club_uid,
        });
        const cat = options.cat;
        const persisted = options.persisted ?? null;
        let nextSlots: TacticSlot[];
        let nextActiveSlotId: string;
        if (persisted) {
          nextSlots = restoreTacticSlots(persisted.slots, cat, result.players);
          nextActiveSlotId = nextSlots.some((slot) => slot.id === persisted.activeSlotId)
            ? persisted.activeSlotId
            : nextSlots[0]!.id;
        } else {
          const freshFormation = initialFormation(cat);
          const fresh = createTacticSlot('tactic-1', '阵型 1', freshFormation, result.players);
          nextSlots = [fresh];
          nextActiveSlotId = fresh.id;
        }
        const nextActive =
          nextSlots.find((slot) => slot.id === nextActiveSlotId) ?? nextSlots[0]!;
        const nextFormation =
          formationById(cat, nextActive.formationId) ?? initialFormation(cat);
        setClub(result.club);
        setSquad(result.players);
        setSquadWarnings(result.warnings);
        setSlots(nextSlots);
        setActiveSlotId(nextActive.id);
        setSelectedSlotId(nextFormation.slots[0]?.id ?? null);
        setQuery(match.short_name || match.name);
        setMatches(null);
        setSearchError(null);
        setInspectorSearch('');
        setSquadFilter('all');
        return true;
      } catch (cause) {
        if (!options.silentError) setSquadError(errorMessage(cause));
        return false;
      } finally {
        setPendingClubUid(null);
        setSquadLoading(false);
      }
    },
    [importId],
  );

  // Boot: catalogue + suggested clubs, then optionally resume the last club.
  useEffect(() => {
    let active = true;
    const bootId = bootRef.current + 1;
    bootRef.current = bootId;
    setCatalogError(null);
    setSquadLoading(false);
    setClub(null);
    setSquad([]);
    setSlots([]);
    setActiveSlotId(null);
    setSelectedSlotId(null);
    setMatches(null);
    setQuery('');
    (async () => {
      try {
        const [cat, suggestionResult] = await Promise.all([
          api.tactics.catalog(),
          api.club.search({ importId, query: '', limit: 12 }),
        ]);
        if (!active || bootRef.current !== bootId) return;
        setCatalog(cat);
        setSuggestions(suggestionResult.matches);
        const persisted = loadPersistedState(importId);
        if (persisted) {
          if (active && bootRef.current === bootId) setSquadLoading(true);
          await loadClubData(
            { club_uid: persisted.clubUid, name: persisted.clubName, short_name: null },
            {
              cat,
              persisted,
              silentError: true,
            },
          );
        }
      } catch (cause) {
        if (!active || bootRef.current !== bootId) return;
        setCatalogError(errorMessage(cause));
      }
    })();
    return () => {
      active = false;
    };
  }, [importId, loadClubData, catalogReloadKey]);

  const activeSlot = useMemo(
    () => slots.find((slot) => slot.id === activeSlotId) ?? slots[0] ?? null,
    [slots, activeSlotId],
  );
  const formation = useMemo(() => {
    if (!catalog) return null;
    return (
      formationById(catalog, activeSlot?.formationId ?? DEFAULT_FORMATION_ID) ??
      initialFormation(catalog)
    );
  }, [catalog, activeSlot?.formationId]);
  const lineup = activeSlot?.lineup ?? EMPTY_LINEUP;
  const phase = activeSlot?.phase ?? 'in_possession';

  const rolesByKey = useMemo(
    () => new Map<string, TacticsRole>((catalog?.roles ?? []).map((role) => [role.key, role])),
    [catalog],
  );
  const playersByUid = useMemo(
    () => new Map<number, SquadPlayer>(squad.map((player) => [player.player_uid, player])),
    [squad],
  );

  const assignedSlots = useMemo(() => {
    const map = new Map<number, string>();
    if (!formation) return map;
    for (const slot of formation.slots) {
      const uid = lineup[slot.id]?.playerUid;
      if (uid !== null && uid !== undefined) map.set(uid, slot.id);
    }
    return map;
  }, [formation, lineup]);

  // Persist every slot for this import so returning to the page resumes them.
  useEffect(() => {
    if (!club || !activeSlot) return;
    savePersistedState(importId, {
      clubUid: club.club_uid,
      clubName: club.name,
      formationId: activeSlot.formationId,
      lineup: activeSlot.lineup,
      phase: activeSlot.phase,
      slots,
      activeSlotId: activeSlot.id,
    });
  }, [importId, club, activeSlot, slots]);

  const slotCards = useMemo(() => {
    if (!catalog) return [];
    return slots.map((slot) => {
      const slotFormation =
        formationById(catalog, slot.formationId) ?? initialFormation(catalog);
      return {
        slot,
        formation: slotFormation,
        summary: summariseLineup(slotFormation, playersByUid, slot.lineup),
      };
    });
  }, [catalog, slots, playersByUid]);

  const selectedSlot = formation?.slots.find((slot) => slot.id === selectedSlotId) ?? null;
  const selectedPlan: SlotPlan | null =
    selectedSlot && lineup[selectedSlot.id]
      ? lineup[selectedSlot.id]!
      : selectedSlot
        ? {
            playerUid: null,
            ipRole: selectedSlot.default_ip_role,
            oopRole: selectedSlot.default_oop_role,
          }
        : null;
  const selectedPlayer =
    selectedPlan?.playerUid != null ? playersByUid.get(selectedPlan.playerUid) ?? null : null;
  const summary = useMemo(
    () => (formation ? summariseLineup(formation, playersByUid, lineup) : null),
    [formation, playersByUid, lineup],
  );

  const candidates = useMemo(() => {
    if (!selectedSlot || !selectedPlan) return [];
    const term = inspectorSearch.trim().toLowerCase();
    return candidateOrder(
      squad,
      selectedSlot,
      selectedPlan.ipRole,
      selectedPlan.oopRole,
    ).filter(({ player }) => {
      if (!term) return true;
      const haystack = [
        player.name ?? '',
        player.primary_position ?? '',
        positionLabel(player.primary_position),
        player.nation_label,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [selectedSlot, selectedPlan, squad, inspectorSearch]);

  const squadCounts = useMemo(() => {
    const counts: Record<SquadFilter, number> = {
      all: squad.length,
      goalkeeper: 0,
      defender: 0,
      midfielder: 0,
      attacker: 0,
      bench: 0,
    };
    for (const player of squad) {
      const group = player.position_group;
      if (group === 'goalkeeper' || group === 'defender' || group === 'midfielder' || group === 'attacker') {
        counts[group] += 1;
      }
      if (!assignedSlots.has(player.player_uid)) counts.bench += 1;
    }
    return counts;
  }, [squad, assignedSlots]);

  const squadRows = useMemo(() => {
    const rows = squad.filter((player) => {
      if (squadFilter === 'all') return true;
      if (squadFilter === 'bench') return !assignedSlots.has(player.player_uid);
      return player.position_group === squadFilter;
    });
    return rows.sort((a, b) => {
      const groupA = POSITION_GROUP_ORDER[a.position_group ?? 'unknown'] ?? 4;
      const groupB = POSITION_GROUP_ORDER[b.position_group ?? 'unknown'] ?? 4;
      if (groupA !== groupB) return groupA - groupB;
      const caA = a.ca ?? -1;
      const caB = b.ca ?? -1;
      if (caB !== caA) return caB - caA;
      return (a.name ?? '').localeCompare(b.name ?? '');
    });
  }, [squad, squadFilter, assignedSlots]);

  const handleSearch = async (event?: FormEvent) => {
    event?.preventDefault();
    const term = query.trim();
    setSearchError(null);
    setSquadError(null);
    if (!term) {
      setMatches(suggestions);
      setSearchedQuery('');
      return;
    }
    setSearchLoading(true);
    try {
      const result = await api.club.search({ importId, query: term, limit: 12 });
      setSearchedQuery(term);
      if (result.count === 1 && result.matches[0] && catalog) {
        setSquadLoading(true);
        await loadClubData(result.matches[0], { cat: catalog });
      } else {
        setMatches(result.matches);
      }
    } catch (cause) {
      setSearchError(errorMessage(cause));
    } finally {
      setSearchLoading(false);
    }
  };

  const handleOpenMatch = async (match: ClubSearchMatch) => {
    if (!catalog) return;
    setSquadLoading(true);
    setSquadError(null);
    await loadClubData(match, { cat: catalog });
  };

  const handleChangeClub = () => {
    setClub(null);
    setSquad([]);
    setSquadWarnings([]);
    setSlots([]);
    setActiveSlotId(null);
    setSelectedSlotId(null);
    setFormationLibraryOpen(false);
    setMatches(null);
    setSquadError(null);
    setSearchError(null);
    setQuery('');
    window.setTimeout(() => searchInputRef.current?.focus(), 0);
  };

  const patchActiveSlot = (
    patch:
      | Partial<Pick<TacticSlot, 'name' | 'formationId' | 'lineup' | 'phase'>>
      | ((slot: TacticSlot) => TacticSlot),
  ) => {
    const targetId = activeSlot?.id;
    if (!targetId) return;
    setSlots((previous) =>
      previous.map((slot) => {
        if (slot.id !== targetId) return slot;
        return typeof patch === 'function' ? patch(slot) : { ...slot, ...patch };
      }),
    );
  };

  const updatePlan = (slotId: string, patch: Partial<SlotPlan>) => {
    const targetId = activeSlot?.id;
    if (!targetId) return;
    setSlots((previous) =>
      previous.map((slot) => {
        if (slot.id !== targetId) return slot;
        const formationSlot = formation?.slots.find((item) => item.id === slotId);
        const current: SlotPlan =
          slot.lineup[slotId] ??
          (formationSlot
            ? {
                playerUid: null,
                ipRole: formationSlot.default_ip_role,
                oopRole: formationSlot.default_oop_role,
              }
            : { playerUid: null, ipRole: '', oopRole: '' });
        return {
          ...slot,
          lineup: { ...slot.lineup, [slotId]: { ...current, ...patch } },
        };
      }),
    );
  };

  const handleRoleChange = (slotId: string, kind: 'ip' | 'oop', value: string) => {
    updatePlan(slotId, kind === 'ip' ? { ipRole: value } : { oopRole: value });
  };

  const handleAssignPlayer = (slotId: string, uid: number) => {
    if (!formation || !activeSlot) return;
    const slot = formation.slots.find((item) => item.id === slotId);
    if (!slot) return;
    const player = playersByUid.get(uid);
    const otherSlotId = assignedSlots.get(uid);
    if (otherSlotId === slotId) return;
    let swappedName: string | null = null;
    if (otherSlotId) {
      const occupantUid = lineup[slotId]?.playerUid ?? null;
      const occupant = occupantUid !== null ? playersByUid.get(occupantUid) : undefined;
      swappedName = occupant?.name ?? null;
    }
    const targetSlotId = activeSlot.id;
    setSlots((previous) =>
      previous.map((item) => {
        if (item.id !== targetSlotId) return item;
        const next: Lineup = { ...item.lineup };
        const target: SlotPlan = {
          ...(next[slotId] ?? {
            playerUid: null,
            ipRole: slot.default_ip_role,
            oopRole: slot.default_oop_role,
          }),
        };
        const occupantUid = target.playerUid;
        if (otherSlotId && next[otherSlotId]) {
          next[otherSlotId] = { ...next[otherSlotId]!, playerUid: occupantUid };
        }
        target.playerUid = uid;
        next[slotId] = target;
        return { ...item, lineup: next };
      }),
    );
    if (otherSlotId) {
      const otherSlot = formation.slots.find((item) => item.id === otherSlotId);
      pushToast(
        'info',
        swappedName
          ? `已让 ${player?.name ?? '该球员'} 与 ${swappedName} 交换位置（${slotDisplayName(slot)} ↔ ${otherSlot ? slotDisplayName(otherSlot) : otherSlotId}）。`
          : `${player?.name ?? '该球员'} 已移到 ${slotDisplayName(slot)}。`,
      );
    } else {
      pushToast('success', `已安排 ${player?.name ?? '该球员'} 出任 ${slotDisplayName(slot)}。`);
    }
  };

  const handleRemovePlayer = (slotId: string) => {
    updatePlan(slotId, { playerUid: null });
  };

  const handleAutoPick = () => {
    if (!formation || !activeSlot) return;
    const next = autoPickLineup(formation, squad, activeSlot.lineup);
    patchActiveSlot({ lineup: next });
    const filled = Object.values(next).filter((plan) => plan.playerUid !== null).length;
    pushToast(
      'success',
      `已按位置与当前职责自动排阵：${filled}/${formation.slots.length} 人落位。`,
    );
  };

  const handleClearLineup = () => {
    if (!formation) return;
    patchActiveSlot({ lineup: defaultLineup(formation) });
    pushToast('info', '已清空场上球员，职责选择保留为默认配置。');
  };

  const handleSelectFormation = (nextId: string) => {
    if (!catalog || !formation || !activeSlot) return;
    const nextFormation = formationById(catalog, nextId);
    if (!nextFormation || nextId === formation.id) {
      setFormationLibraryOpen(false);
      return;
    }
    const nextLineup = carryLineupToFormation(formation, lineup, nextFormation);
    const carried = Object.values(nextLineup).filter((plan) => plan.playerUid !== null).length;
    const slotName = activeSlot.name;
    patchActiveSlot({ formationId: nextId, lineup: nextLineup });
    setSelectedSlotId(nextFormation.slots[0]?.id ?? null);
    setFormationLibraryOpen(false);
    pushToast(
      'info',
      `已为「${slotName}」切换为 ${nextFormation.name}：${carried} 名球员完成落位，其余位置可手动调整。`,
    );
  };

  const handleSelectSlot = (slotId: string) => {
    if (!catalog || slotId === activeSlot?.id) return;
    const target = slots.find((slot) => slot.id === slotId);
    if (!target) return;
    const targetFormation =
      formationById(catalog, target.formationId) ?? initialFormation(catalog);
    setActiveSlotId(target.id);
    setSelectedSlotId(targetFormation.slots[0]?.id ?? null);
    setInspectorSearch('');
    setFormationLibraryOpen(false);
  };

  const handleAddSlot = () => {
    if (!catalog || slots.length >= MAX_TACTIC_SLOTS) return;
    const nextFormation = initialFormation(catalog);
    const fresh = createTacticSlot(
      nextTacticSlotId(slots),
      nextTacticSlotName(slots),
      nextFormation,
      squad,
    );
    const filled = Object.values(fresh.lineup).filter((plan) => plan.playerUid !== null).length;
    setSlots((previous) => [...previous, fresh]);
    setActiveSlotId(fresh.id);
    setSelectedSlotId(nextFormation.slots[0]?.id ?? null);
    setInspectorSearch('');
    setFormationLibraryOpen(false);
    pushToast(
      'success',
      `已新增战术槽位「${fresh.name}」（${nextFormation.name}），自动排阵 ${filled}/${nextFormation.slots.length} 人。`,
    );
  };

  const handleDuplicateSlot = () => {
    if (!activeSlot || slots.length >= MAX_TACTIC_SLOTS) return;
    const copy: TacticSlot = {
      ...activeSlot,
      id: nextTacticSlotId(slots),
      name: duplicateTacticSlotName(activeSlot.name, slots),
      lineup: cloneLineup(activeSlot.lineup),
    };
    setSlots((previous) => [...previous, copy]);
    setActiveSlotId(copy.id);
    setInspectorSearch('');
    setFormationLibraryOpen(false);
    pushToast(
      'success',
      `已复制「${activeSlot.name}」为「${copy.name}」，可独立调整阵型、首发与职责。`,
    );
  };

  const handleDeleteSlot = () => {
    if (!catalog || !activeSlot || slots.length <= 1) return;
    const index = slots.findIndex((slot) => slot.id === activeSlot.id);
    const remaining = slots.filter((slot) => slot.id !== activeSlot.id);
    const nextActive = remaining[Math.min(index, remaining.length - 1)] ?? remaining[0]!;
    const nextFormation =
      formationById(catalog, nextActive.formationId) ?? initialFormation(catalog);
    setSlots(remaining);
    setActiveSlotId(nextActive.id);
    setSelectedSlotId(nextFormation.slots[0]?.id ?? null);
    setInspectorSearch('');
    setFormationLibraryOpen(false);
    pushToast(
      'info',
      `已删除战术槽位「${activeSlot.name}」，当前切换到「${nextActive.name}」。`,
    );
  };

  const handleRenameSlot = (value: string) => {
    patchActiveSlot({ name: value.slice(0, MAX_TACTIC_SLOT_NAME_LENGTH) });
  };

  const handleSlotNameBlur = () => {
    if (!activeSlot) return;
    const trimmed = activeSlot.name.trim();
    if (!trimmed) {
      patchActiveSlot({ name: nextTacticSlotName(slots) });
    } else if (trimmed !== activeSlot.name) {
      patchActiveSlot({ name: trimmed });
    }
  };

  const handlePhaseChange = (nextPhase: TacticsPhase) => {
    patchActiveSlot({ phase: nextPhase });
  };

  const quickFormation = catalog ? initialFormation(catalog) : null;

  if (catalogError) {
    return (
      <div className="space-y-5" data-testid="my-club-page">
        <PageHeader eyebrow="战术室" title="我的俱乐部" />
        <ErrorPanel
          title="无法加载战术目录"
          message={`${catalogError}\n请确认 Python sidecar 正常运行后重试。`}
          onRetry={() => {
            setCatalogError(null);
            setCatalog(null);
            setCatalogReloadKey((tick) => tick + 1);
          }}
          testId="club-catalog-error"
        />
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="space-y-5" data-testid="my-club-page">
        <PageHeader eyebrow="战术室" title="我的俱乐部" />
        <div className="flex items-center gap-2 py-10 text-12 text-text-muted" data-testid="club-loading">
          <Spinner size={18} />
          正在加载 FM 位置、职责与阵型目录…
        </div>
      </div>
    );
  }

  const clubAvgAge = avgAge(squad);

  return (
    <div className="space-y-5" data-testid="my-club-page">
      <PageHeader
        eyebrow="战术室"
        title="我的俱乐部"
        titleId="my-club-title"
        description="输入俱乐部名称，从当前存档调出全队阵容；再用 FM26/27 的全部位置、阶段职责与阵型，把球员摆上战术板做实验。"
      />

      {importStatus !== 'ready' ? (
        <Alert tone="warn" title="当前导入尚未就绪">
          请等待导入完成，或先在「导入存档」切换到状态为 ready 的存档。
        </Alert>
      ) : null}

      {!club ? (
        <>
          <section className="card relative overflow-hidden" data-testid="club-hero">
            <div className="grid items-stretch gap-0 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)]">
              <div className="relative z-10 p-6 lg:p-8">
                <div className="text-22 font-bold leading-tight tracking-tight text-text-primary lg:text-24">
                  把存档里的球队，
                  <br />
                  摆上战术板。
                </div>
                <p className="mt-3 max-w-xl text-12 leading-6 text-text-secondary">
                  直接输入俱乐部名称或简称（例如「{suggestions[0]?.short_name ?? suggestions[0]?.name ?? 'Northbridge'}」）。
                  系统会从当前存档读取该队全部球员，并自动排出与阵型、职责最契合的首发。
                </p>

                <form className="mt-5 flex flex-col gap-2.5 sm:flex-row" onSubmit={handleSearch}>
                  <div className="relative min-w-0 flex-1">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted">
                      <SearchIcon size={17} />
                    </span>
                    <input
                      ref={searchInputRef}
                      type="search"
                      className="input h-12 pl-10 text-13"
                      placeholder="输入俱乐部名称，例如：阿斯顿维拉"
                      aria-label="俱乐部名称"
                      data-testid="club-search-input"
                      value={query}
                      onChange={(event) => setQuery(event.currentTarget.value)}
                      disabled={importStatus !== 'ready'}
                    />
                  </div>
                  <Button
                    type="submit"
                    className="h-12 px-5 text-13"
                    data-testid="club-search-submit"
                    disabled={searchLoading || importStatus !== 'ready'}
                  >
                    {searchLoading ? <Spinner size={15} /> : <SearchIcon size={16} />}
                    查找俱乐部
                  </Button>
                </form>

                {searchError ? (
                  <div className="mt-3">
                    <Alert tone="danger" title="搜索失败">
                      {searchError}
                    </Alert>
                  </div>
                ) : null}
                {squadError ? (
                  <div className="mt-3">
                    <Alert tone="danger" title="无法读取该俱乐部阵容" testId="club-squad-error">
                      {squadError}
                    </Alert>
                  </div>
                ) : null}

                {matches !== null ? (
                  <div className="mt-4" data-testid="club-matches">
                    {matches.length === 0 ? (
                      <div data-testid="club-no-results">
                        <Alert tone="warn" title="没有找到匹配的俱乐部">
                          没有俱乐部名称或简称包含「{searchedQuery}」。请检查拼写，或只输入简称的一部分（如「维拉」）。
                        </Alert>
                      </div>
                    ) : (
                      <>
                        <div className="mb-2 text-11 text-text-muted">
                          {searchedQuery
                            ? `找到 ${matches.length} 家匹配「${searchedQuery}」的俱乐部，选择一家查看阵容：`
                            : '当前存档中球员人数较多的俱乐部：'}
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {matches.map((match) => (
                            <button
                              key={match.club_uid}
                              type="button"
                              onClick={() => void handleOpenMatch(match)}
                              data-testid={`club-match-${match.club_uid}`}
                              disabled={pendingClubUid !== null}
                              className="flex items-center justify-between gap-3 rounded-panel border border-line-subtle bg-surface-2/50 px-3.5 py-2.5 text-left transition-colors hover:border-accent/50 hover:bg-accent-subtle disabled:opacity-60"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-13 font-semibold text-text-primary">
                                  {match.name}
                                </span>
                                <span className="block truncate text-10 text-text-muted">
                                  {match.short_name && match.short_name !== match.name
                                    ? `${match.short_name} · `
                                    : ''}
                                  {formatNumber(match.player_count)} 名球员
                                </span>
                              </span>
                              {pendingClubUid === match.club_uid ? (
                                <Spinner size={15} className="shrink-0 text-accent" />
                              ) : (
                                <span className="shrink-0 text-11 font-semibold text-accent">查看阵容</span>
                              )}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                ) : null}

                {matches === null && suggestions.length > 0 ? (
                  <div className="mt-4" data-testid="club-suggestions">
                    <div className="mb-2 text-10 font-semibold text-text-muted">
                      当前存档中的俱乐部 · 点击直接打开
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {suggestions.slice(0, 10).map((item) => (
                        <button
                          key={item.club_uid}
                          type="button"
                          className="chip-button"
                          data-testid={`club-suggestion-${item.club_uid}`}
                          onClick={() => void handleOpenMatch(item)}
                          disabled={pendingClubUid !== null}
                        >
                          {item.short_name || item.name}
                          <span className="font-mono text-10 text-text-muted">{item.player_count}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="relative hidden items-center justify-center overflow-hidden border-l border-line-subtle bg-surface-2/60 p-6 lg:flex">
                {quickFormation ? (
                  <div className="w-full max-w-[280px]">
                    <div className="mb-3 flex items-center justify-between text-10 font-semibold text-text-muted">
                      <span>示例阵型</span>
                      <span className="font-mono">{quickFormation.name}</span>
                    </div>
                    <MiniPitch formation={quickFormation} className="shadow-card" />
                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div>
                        <div className="font-mono text-18 font-bold tabular-nums text-text-primary">
                          {catalog.meta.formation_count}
                        </div>
                        <div className="text-10 text-text-muted">套阵型</div>
                      </div>
                      <div>
                        <div className="font-mono text-18 font-bold tabular-nums text-text-primary">
                          {catalog.meta.role_count}
                        </div>
                        <div className="text-10 text-text-muted">项阶段职责</div>
                      </div>
                      <div>
                        <div className="font-mono text-18 font-bold tabular-nums text-text-primary">
                          {catalog.meta.position_count}
                        </div>
                        <div className="text-10 text-text-muted">个位置</div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <section className="grid gap-3 md:grid-cols-3" aria-label="使用步骤">
            {[
              {
                title: '调出阵容',
                body: '输入俱乐部全称、简称或其中几个字；多家匹配时逐一点选，数据来自当前导入快照。',
              },
              {
                title: '选择阵型与职责',
                body: `${catalog.meta.fm26_formation_count} 套 FM26/27 预设 + ${catalog.meta.classic_formation_count} 套经典扩展；每个位置分别选择有球与无球职责。`,
              },
              {
                title: '手动实验',
                body: '选中场上位置后换人、换职责或整队自动排阵；点击其他位置上的球员即可互换。',
              },
            ].map((step, index) => (
              <div key={step.title} className="card-flat p-4">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-11 font-bold text-accent">0{index + 1}</span>
                  <h2 className="text-13 font-semibold text-text-primary">{step.title}</h2>
                </div>
                <p className="mt-1.5 text-11 leading-5 text-text-secondary">{step.body}</p>
              </div>
            ))}
          </section>
        </>
      ) : null}

      {squadLoading && !club ? (
        <div className="flex items-center gap-2 py-10 text-12 text-text-muted" data-testid="club-loading">
          <Spinner size={18} />
          正在读取俱乐部阵容并计算位置与职责契合度…
        </div>
      ) : null}

      {squadError && club ? (
        <Alert tone="danger" title="操作失败">
          {squadError}
        </Alert>
      ) : null}

      {club && formation && summary ? (
        <>
          {/* ---- compact search strip while a club is open ---- */}
          <section className="card p-4 lg:p-5" data-testid="club-header">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-panel border border-accent/30 bg-accent-subtle text-20 font-black text-accent">
                  {playerInitial(club.short_name || club.name)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h2
                      className="truncate text-20 font-bold tracking-tight text-text-primary"
                      data-testid="club-name"
                    >
                      {club.name}
                    </h2>
                    {club.short_name && club.short_name !== club.name ? (
                      <span className="text-11 font-medium text-text-muted">{club.short_name}</span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-11 text-text-secondary">
                    <span>
                      <span className="font-mono font-semibold tabular-nums text-text-primary">
                        {club.player_count}
                      </span>{' '}
                      名球员
                    </span>
                    {clubAvgAge !== null ? (
                      <span>
                        平均年龄{' '}
                        <span className="font-mono font-semibold tabular-nums text-text-primary">
                          {clubAvgAge.toFixed(1)}
                        </span>
                      </span>
                    ) : null}
                    {club.last_league_position !== null ? (
                      <span>
                        上赛季联赛第{' '}
                        <span className="font-mono font-semibold tabular-nums text-text-primary">
                          {club.last_league_position}
                        </span>
                      </span>
                    ) : null}
                    <span className="text-text-muted">来自当前导入 · 含梯队与预备队球员</span>
                  </div>
                </div>
              </div>
              <Button
                variant="secondary"
                className="h-9 px-3.5"
                onClick={handleChangeClub}
                data-testid="club-change-button"
              >
                <SearchIcon size={15} />
                更换俱乐部
              </Button>
            </div>

            <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-line-subtle pt-4">
              <div className="flex min-w-0 flex-wrap items-end gap-2.5">
                <div className="min-w-0">
                  <label className="label" htmlFor="formation-select">
                    阵型
                  </label>
                  <select
                    id="formation-select"
                    className="select h-10 w-[260px] max-w-full font-semibold sm:w-[300px]"
                    data-testid="formation-select"
                    value={formation.id}
                    onChange={(event) => handleSelectFormation(event.currentTarget.value)}
                  >
                    <optgroup label={`FM26/27 预设（${catalog.meta.fm26_formation_count}）`}>
                      {catalog.formations
                        .filter((item) => item.family === 'fm26')
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {item.subtitle}
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label={`经典扩展（${catalog.meta.classic_formation_count}）`}>
                      {catalog.formations
                        .filter((item) => item.family === 'classic')
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {item.subtitle}
                          </option>
                        ))}
                    </optgroup>
                  </select>
                </div>
                <Button
                  variant="secondary"
                  className="h-10"
                  onClick={() => setFormationLibraryOpen(true)}
                  data-testid="formation-library-button"
                >
                  <span className="grid grid-cols-2 gap-[3px]" aria-hidden="true">
                    <span className="h-1.5 w-1.5 rounded-[2px] bg-current" />
                    <span className="h-1.5 w-1.5 rounded-[2px] bg-current" />
                    <span className="h-1.5 w-1.5 rounded-[2px] bg-current" />
                    <span className="h-1.5 w-1.5 rounded-[2px] bg-current" />
                  </span>
                  阵型库
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  className="h-10"
                  onClick={handleClearLineup}
                  data-testid="lineup-clear-button"
                >
                  清空阵容
                </Button>
                <Button
                  className="h-10"
                  onClick={handleAutoPick}
                  data-testid="lineup-auto-button"
                >
                  自动排阵
                </Button>
              </div>
            </div>
            <p className="mt-2.5 text-11 leading-5 text-text-muted">{formation.description}</p>
          </section>

          {/* ---- tactic slots ---- */}
          <section className="card p-4 lg:p-5" data-testid="tactic-slots" aria-label="战术阵型槽位">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                <h2 className="eyebrow">战术槽位</h2>
                <span
                  className="rounded-chip border border-line-subtle bg-surface-2 px-2 py-0.5 font-mono text-10 font-bold tabular-nums leading-4 text-text-secondary"
                  data-testid="tactic-slot-count"
                >
                  {slots.length} / {MAX_TACTIC_SLOTS}
                </span>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="tactic-slot-name"
                    className="text-11 font-semibold text-text-secondary"
                  >
                    当前槽位
                  </label>
                  <input
                    id="tactic-slot-name"
                    type="text"
                    className="input h-8 w-[168px] text-11 font-semibold"
                    data-testid="tactic-slot-name-input"
                    aria-label="当前槽位名称"
                    maxLength={MAX_TACTIC_SLOT_NAME_LENGTH}
                    value={activeSlot?.name ?? ''}
                    onChange={(event) => handleRenameSlot(event.currentTarget.value)}
                    onBlur={handleSlotNameBlur}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === 'Escape') {
                        event.currentTarget.blur();
                      }
                    }}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-11"
                  onClick={handleDuplicateSlot}
                  disabled={!activeSlot || slots.length >= MAX_TACTIC_SLOTS}
                  title={
                    slots.length >= MAX_TACTIC_SLOTS
                      ? `最多保存 ${MAX_TACTIC_SLOTS} 个战术槽位`
                      : '复制当前槽位的阵型、首发、职责与阶段'
                  }
                  data-testid="tactic-slot-duplicate"
                >
                  <CopyIcon size={14} />
                  复制当前
                </Button>
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-11"
                  onClick={handleAddSlot}
                  disabled={slots.length >= MAX_TACTIC_SLOTS}
                  title={
                    slots.length >= MAX_TACTIC_SLOTS
                      ? `最多保存 ${MAX_TACTIC_SLOTS} 个战术槽位`
                      : '新增一个独立槽位并自动排阵'
                  }
                  data-testid="tactic-slot-add"
                >
                  <PlusIcon size={14} />
                  新增槽位
                </Button>
                <button
                  type="button"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-control border border-line-subtle bg-surface-1 text-text-secondary transition-colors hover:border-danger/40 hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={handleDeleteSlot}
                  disabled={slots.length <= 1}
                  title={
                    slots.length <= 1
                      ? '至少保留一个战术槽位'
                      : `删除当前槽位「${activeSlot?.name ?? ''}」`
                  }
                  aria-label="删除当前战术槽位"
                  data-testid="tactic-slot-delete"
                >
                  <TrashIcon size={15} />
                </button>
              </div>
            </div>

            <div
              className="mt-3 flex flex-wrap gap-2.5"
              role="group"
              aria-label="选择战术槽位"
              data-testid="tactic-slot-list"
            >
              {slotCards.map(({ slot, formation: slotFormation, summary: slotSummary }) => {
                const active = slot.id === activeSlot?.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => handleSelectSlot(slot.id)}
                    aria-pressed={active}
                    data-testid={`tactic-slot-${slot.id}`}
                    data-slot-id={slot.id}
                    data-active={active}
                    data-formation={slotFormation.id}
                    data-filled={slotSummary.filled}
                    className={`flex min-h-[84px] min-w-[196px] max-w-[320px] flex-1 items-stretch gap-2.5 rounded-panel border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-accent bg-accent-subtle'
                        : 'border-line-subtle bg-surface-2/50 hover:border-line-strong hover:bg-surface-2'
                    }`}
                  >
                    <MiniPitch formation={slotFormation} className="w-[42px] shrink-0 self-center" />
                    <span className="flex min-w-0 flex-1 flex-col justify-center">
                      <span className="flex items-center justify-between gap-1.5">
                        <span
                          className="truncate text-12 font-bold leading-4 text-text-primary"
                          title={slot.name}
                        >
                          {slot.name}
                        </span>
                        {active ? (
                          <span className="shrink-0 rounded-chip bg-accent px-1.5 py-0.5 text-[9px] font-bold leading-none text-text-inverse">
                            当前
                          </span>
                        ) : null}
                      </span>
                      <span
                        className="mt-0.5 truncate text-10 font-semibold leading-4 text-text-secondary"
                        title={`${slotFormation.name} · ${slotFormation.subtitle}`}
                      >
                        {slotFormation.name}
                      </span>
                      <span className="mt-1 flex items-center gap-x-1 whitespace-nowrap font-mono text-10 leading-4 tabular-nums text-text-muted">
                        <span className={`font-bold ${badgeToneFit(slotSummary.combined)}`}>
                          {formatFit(slotSummary.combined)}
                        </span>
                        <span>/20</span>
                        <span>
                          · {slotSummary.filled}/{slotSummary.slots} 人
                        </span>
                        <span>· {slot.phase === 'in_possession' ? '有球' : '无球'}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 text-10 leading-4 text-text-muted">
              每个槽位独立自动保存阵型、首发、职责与编辑阶段；切换槽位不会影响其他槽位。
            </p>
          </section>

          {squadWarnings.map((warning) => (
            <Alert key={warning} tone="info">
              {warning}
            </Alert>
          ))}

          {/* ---- summary strip ---- */}
          <section
            className="card grid grid-cols-2 divide-line-subtle sm:grid-cols-4 sm:divide-x"
            data-testid="lineup-summary"
            data-filled={summary.filled}
            data-combined={summary.combined ?? ''}
            aria-label="首发契合概览"
          >
            <div className="px-4 py-3.5 lg:px-5">
              <div className="eyebrow">已落位</div>
              <div className="mt-1 font-mono text-20 font-semibold tabular-nums text-text-primary">
                {summary.filled}
                <span className="text-12 font-medium text-text-muted"> / {summary.slots}</span>
              </div>
              <div className="mt-0.5 text-10 text-text-muted">场上 11 个位置</div>
            </div>
            <div className="px-4 py-3.5 lg:px-5">
              <div className="eyebrow">综合契合</div>
              <div
                className={`mt-1 font-mono text-20 font-semibold tabular-nums ${badgeToneFit(summary.combined)}`}
              >
                {formatFit(summary.combined)}
                <span className="text-12 font-medium text-text-muted"> / 20</span>
              </div>
              <div className="mt-0.5 text-10 text-text-muted">
                {closenessLabel(summary.combined)} · 编辑指标
              </div>
            </div>
            <div className="px-4 py-3.5 lg:px-5">
              <div className="eyebrow">位置契合</div>
              <div className="mt-1 font-mono text-20 font-semibold tabular-nums text-text-primary">
                {formatFit(summary.position)}
                <span className="text-12 font-medium text-text-muted"> / 20</span>
              </div>
              <div className="mt-0.5 text-10 text-text-muted">60% 权重 · 存档位置熟练优先</div>
            </div>
            <div className="px-4 py-3.5 lg:px-5">
              <div className="eyebrow">职责契合</div>
              <div className="mt-1 flex items-baseline gap-2 font-mono text-20 font-semibold tabular-nums text-text-primary">
                <span>
                  {formatFit(summary.ip)}
                  <span className="text-10 font-medium text-text-muted"> 有球</span>
                </span>
                <span className="text-11 text-text-muted">/</span>
                <span>
                  {formatFit(summary.oop)}
                  <span className="text-10 font-medium text-text-muted"> 无球</span>
                </span>
              </div>
              <div className="mt-0.5 text-10 text-text-muted">各 20% 权重 · 编辑属性评分</div>
            </div>
          </section>

          {/* ---- board + inspector ---- */}
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_372px]">
            <section className="card p-4 lg:p-5" aria-label="战术板">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex rounded-control border border-line-subtle bg-surface-2 p-1"
                  role="group"
                  aria-label="编辑阶段"
                >
                  {(
                    [
                      { id: 'in_possession' as const, label: '有球阶段', testId: 'phase-ip', count: catalog.meta.ip_role_count },
                      { id: 'out_of_possession' as const, label: '无球阶段', testId: 'phase-oop', count: catalog.meta.oop_role_count },
                    ]
                  ).map((item) => {
                    const active = phase === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={item.testId}
                        data-active={active}
                        onClick={() => handlePhaseChange(item.id)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-chip px-3 text-11 font-semibold transition-colors ${
                          active
                            ? 'bg-accent text-text-inverse'
                            : 'text-text-secondary hover:bg-surface-1 hover:text-text-primary'
                        }`}
                      >
                        {item.label}
                        <span className="font-mono text-10 tabular-nums opacity-80">{item.count}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 text-10 text-text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                    已落位
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full border border-dashed border-text-muted" aria-hidden="true" />
                    空位
                  </span>
                  <span className="hidden sm:inline">· 点击位置卡编辑</span>
                </div>
              </div>

              <div className="mx-auto w-full max-w-[560px]">
                <TacticsPitch
                  formation={formation}
                  lineup={lineup}
                  playersByUid={playersByUid}
                  rolesByKey={rolesByKey}
                  phase={phase}
                  selectedSlotId={selectedSlotId}
                  onSelectSlot={(slotId) => setSelectedSlotId(slotId)}
                />
              </div>
              <p className="mt-3 text-center text-10 leading-4 text-text-muted">
                综合契合 = 60% 位置契合 + 20% 有球职责 + 20% 无球职责（缺失项按可用权重折算）。
                位置与职责评分是 PitchLens 辅助指标，不是 FM 官方评分。
              </p>
            </section>

            <aside
              className="card sticky top-4 overflow-hidden"
              aria-label="位置设置"
              data-testid="slot-inspector"
            >
              {selectedSlot && selectedPlan ? (
                <>
                  <div className="border-b border-line-subtle bg-surface-2/50 px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded-chip border border-line-subtle bg-surface-1 px-1.5 py-0.5 font-mono text-10 font-bold text-text-primary">
                            {slotPositionCode(selectedSlot)}
                          </span>
                          <h2
                            className="truncate text-15 font-bold text-text-primary"
                            data-testid="slot-inspector-title"
                          >
                            {slotDisplayName(selectedSlot)}
                          </h2>
                        </div>
                        <div className="mt-1 text-10 text-text-muted">
                          位置：{positionLabel(selectedSlot.position)}（{selectedSlot.position}） ·{' '}
                          {selectedSlot.slot_group_label}
                        </div>
                      </div>
                      {selectedPlayer ? (
                        <button
                          type="button"
                          className="shrink-0 rounded-control border border-line-subtle bg-surface-1 px-2.5 py-1.5 text-10 font-semibold text-text-secondary transition-colors hover:border-danger/40 hover:text-danger"
                          onClick={() => handleRemovePlayer(selectedSlot.id)}
                          data-testid="inspector-remove-player"
                        >
                          移出阵容
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-4 p-4">
                    {selectedPlayer ? (
                      <div className="rounded-panel border border-line-subtle bg-surface-2/45 p-3">
                        <div className="flex items-center gap-2.5">
                          <SquadPlayerAvatar name={selectedPlayer.name} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-13 font-semibold text-text-primary">
                              {selectedPlayer.name ?? '未知球员'}
                            </div>
                            <div className="mt-0.5 truncate text-10 text-text-muted">
                              {selectedPlayer.age !== null ? `${selectedPlayer.age} 岁 · ` : ''}
                              {selectedPlayer.nation_label} · 主位置{' '}
                              {positionLabel(selectedPlayer.primary_position)}
                              {selectedPlayer.ca !== null
                                ? ` · CA ${selectedPlayer.ca}${selectedPlayer.pa !== null ? ` / PA ${selectedPlayer.pa}` : ''}`
                                : ''}
                            </div>
                          </div>
                        </div>
                        {(() => {
                          const fit = fitBreakdown(
                            selectedPlayer,
                            selectedSlot,
                            selectedPlan.ipRole,
                            selectedPlan.oopRole,
                          );
                          const positionEntry =
                            selectedPlayer.position_fit[selectedSlot.position];
                          return (
                            <div className="mt-3 space-y-2.5">
                              <FitMeter
                                label="综合契合"
                                value={fit.combined}
                                hint={closenessLabel(fit.combined)}
                              />
                              <div className="grid grid-cols-3 gap-2.5">
                                <FitMeter
                                  label="位置"
                                  value={fit.position}
                                  hint={
                                    positionEntry
                                      ? formatSourceLabel(positionEntry.source)
                                      : undefined
                                  }
                                />
                                <FitMeter label="有球" value={fit.ip} />
                                <FitMeter label="无球" value={fit.oop} />
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="rounded-panel border border-dashed border-line-strong bg-surface-2/25 px-3 py-2.5 text-11 leading-5 text-text-secondary">
                        这个位置还没有球员。从下方候选名单中选一名球员，或点击「自动排阵」。
                      </div>
                    )}

                    {/* phase roles */}
                    <div className={phase === 'in_possession' ? '' : 'opacity-75'}>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="label mb-0" htmlFor="role-select-ip">
                          有球职责
                        </label>
                        <span className="font-mono text-10 text-text-muted">
                          {selectedSlot.allowed_ip_roles.length} 项可选
                        </span>
                      </div>
                      <select
                        id="role-select-ip"
                        className="select h-9 w-full text-11"
                        data-testid="role-select-ip"
                        value={selectedPlan.ipRole}
                        onChange={(event) =>
                          handleRoleChange(selectedSlot.id, 'ip', event.currentTarget.value)
                        }
                      >
                        {selectedSlot.allowed_ip_roles.map((key) => {
                          const role = rolesByKey.get(key);
                          return (
                            <option key={key} value={key}>
                              {role ? `${role.name_zh} · ${role.name}` : key}
                            </option>
                          );
                        })}
                      </select>
                      {(() => {
                        const role = rolesByKey.get(selectedPlan.ipRole);
                        return role ? (
                          <div className="mt-1.5" data-testid="role-info-ip">
                            <div className="text-11 leading-5 text-text-secondary">{role.description}</div>
                            {role.tags.length ? (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {role.tags.map((tag) => (
                                  <span key={tag} className="chip">{tag}</span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : null;
                      })()}
                    </div>

                    <div className={phase === 'out_of_possession' ? '' : 'opacity-75'}>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="label mb-0" htmlFor="role-select-oop">
                          无球职责
                        </label>
                        <span className="font-mono text-10 text-text-muted">
                          {selectedSlot.allowed_oop_roles.length} 项可选
                        </span>
                      </div>
                      <select
                        id="role-select-oop"
                        className="select h-9 w-full text-11"
                        data-testid="role-select-oop"
                        value={selectedPlan.oopRole}
                        onChange={(event) =>
                          handleRoleChange(selectedSlot.id, 'oop', event.currentTarget.value)
                        }
                      >
                        {selectedSlot.allowed_oop_roles.map((key) => {
                          const role = rolesByKey.get(key);
                          return (
                            <option key={key} value={key}>
                              {role ? `${role.name_zh} · ${role.name}` : key}
                            </option>
                          );
                        })}
                      </select>
                      {(() => {
                        const role = rolesByKey.get(selectedPlan.oopRole);
                        return role ? (
                          <div className="mt-1.5" data-testid="role-info-oop">
                            <div className="text-11 leading-5 text-text-secondary">
                              {role.descriptor ? (
                                <span className="mr-1.5 font-semibold text-text-primary">{role.descriptor}</span>
                              ) : null}
                              {role.description}
                            </div>
                            {role.tags.length ? (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {role.tags.map((tag) => (
                                  <span key={tag} className="chip">{tag}</span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : null;
                      })()}
                    </div>

                    {/* candidates */}
                    <div className="border-t border-line-subtle pt-3.5">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h3 className="text-12 font-semibold text-text-primary">候选球员</h3>
                        <span className="text-10 text-text-muted">按综合契合排序</span>
                      </div>
                      <div className="relative mb-2">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted">
                          <SearchIcon size={14} />
                        </span>
                        <input
                          type="search"
                          className="input h-8 pl-8 text-11"
                          placeholder="筛选姓名、位置或国籍"
                          aria-label="筛选候选球员"
                          data-testid="inspector-player-search"
                          value={inspectorSearch}
                          onChange={(event) => setInspectorSearch(event.currentTarget.value)}
                        />
                      </div>
                      <div
                        className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1"
                        data-testid="candidate-list"
                      >
                        {candidates.length === 0 ? (
                          <div className="px-1 py-4 text-center text-11 text-text-muted">
                            没有符合筛选的球员。
                          </div>
                        ) : (
                          candidates.map(({ player, fit }) => {
                            const current = selectedPlan.playerUid === player.player_uid;
                            const otherSlotId = assignedSlots.get(player.player_uid);
                            const otherSlot =
                              otherSlotId && otherSlotId !== selectedSlot.id
                                ? formation.slots.find((slot) => slot.id === otherSlotId)
                                : undefined;
                            return (
                              <button
                                key={player.player_uid}
                                type="button"
                                data-testid={`candidate-${player.player_uid}`}
                                disabled={current}
                                onClick={() => handleAssignPlayer(selectedSlot.id, player.player_uid)}
                                className={`flex w-full items-center gap-2.5 rounded-control border px-2.5 py-2 text-left transition-colors ${
                                  current
                                    ? 'border-accent bg-accent-subtle'
                                    : 'border-line-subtle bg-surface-1 hover:border-line-strong hover:bg-surface-2'
                                } disabled:cursor-default`}
                              >
                                <SquadPlayerAvatar name={player.name} size="sm" />
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center gap-1.5">
                                    <span className="truncate text-12 font-semibold text-text-primary">
                                      {player.name ?? '未知球员'}
                                    </span>
                                    <span className="shrink-0 rounded-[3px] bg-surface-2 px-1 font-mono text-[10px] font-bold text-text-secondary">
                                      {player.primary_position ?? '—'}
                                    </span>
                                  </span>
                                  <span className="mt-0.5 block truncate text-10 text-text-muted">
                                    {player.age !== null ? `${player.age} 岁` : '年龄—'}
                                    {player.ca !== null ? ` · CA ${player.ca}` : ''}
                                    {' · '}
                                    位置 {formatFit(fit.position)} / 有球 {formatFit(fit.ip)} / 无球 {formatFit(fit.oop)}
                                  </span>
                                </span>
                                <span className="flex shrink-0 flex-col items-end gap-0.5">
                                  <span className={`font-mono text-13 font-bold tabular-nums ${badgeToneFit(fit.combined)}`}>
                                    {formatFit(fit.combined)}
                                  </span>
                                  <span className="text-9 font-semibold text-text-muted">
                                    {current
                                      ? '当前'
                                      : otherSlot
                                        ? `已在${slotDisplayName(otherSlot)} · 点击互换`
                                        : closenessLabel(fit.combined)}
                                  </span>
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="px-4 py-8 text-center text-12 text-text-muted">
                  点击战术板上的任意位置卡，选择球员与有球 / 无球职责。
                </div>
              )}
            </aside>
          </div>

          {/* ---- full squad list ---- */}
          <section className="card overflow-hidden" aria-label="俱乐部阵容" data-testid="squad-list">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line-subtle px-5 py-4">
              <div>
                <h2 className="text-15 font-semibold tracking-tight text-text-primary">
                  俱乐部阵容
                  <span className="ml-2 font-mono text-12 font-semibold text-text-muted">
                    {squad.length}
                  </span>
                </h2>
                <p className="mt-0.5 text-11 text-text-muted">
                  {selectedSlot ? (
                    <>
                      已选中 <span className="font-semibold text-text-primary">{slotDisplayName(selectedSlot)}</span>：
                      点击右侧「放入」即可安排球员。
                    </>
                  ) : (
                    '先在战术板上选中一个位置，再点击右侧「放入」安排球员。'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="筛选阵容">
                {SQUAD_FILTERS.map((filter) => {
                  const active = squadFilter === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      className="chip-button"
                      data-testid={`squad-filter-${filter.id}`}
                      data-active={active}
                      aria-pressed={active}
                      onClick={() => setSquadFilter(filter.id)}
                    >
                      {filter.label}
                      <span className="font-mono text-10 tabular-nums opacity-70">
                        {squadCounts[filter.id]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="max-h-[560px] overflow-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-surface-2 text-10 font-semibold text-text-muted">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">球员</th>
                    <th className="px-3 py-2.5 font-semibold">位置</th>
                    <th className="px-3 py-2.5 text-right font-semibold">年龄</th>
                    <th className="px-3 py-2.5 text-right font-semibold">CA / PA</th>
                    <th className="px-3 py-2.5 font-semibold">位置契合（首选）</th>
                    <th className="px-5 py-2.5 text-right font-semibold">落位</th>
                  </tr>
                </thead>
                <tbody>
                  {squadRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-12 text-text-muted">
                        该筛选条件下没有球员。
                      </td>
                    </tr>
                  ) : (
                    squadRows.map((player) => {
                      const slotId = assignedSlots.get(player.player_uid);
                      const assignedSlot =
                        slotId && formation ? formation.slots.find((slot) => slot.id === slotId) : undefined;
                      const primaryEntry = player.primary_position
                        ? player.position_fit[player.primary_position]
                        : undefined;
                      const otherPositions = [
                        ...player.natural_positions,
                        ...player.accomplished_positions,
                      ].filter((code) => code !== player.primary_position);
                      return (
                        <tr
                          key={player.player_uid}
                          className="border-t border-line-subtle transition-colors hover:bg-row-hover"
                          data-testid={`squad-row-${player.player_uid}`}
                          data-assigned-slot={slotId ?? ''}
                        >
                          <td className="px-5 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <SquadPlayerAvatar name={player.name} size="sm" />
                              <div className="min-w-0">
                                <div className="truncate text-12 font-semibold text-text-primary">
                                  {player.name ?? '未知球员'}
                                </div>
                                <div className="truncate text-10 text-text-muted">
                                  {player.nation_label}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="rounded-chip border border-line-subtle bg-surface-2 px-1.5 py-0.5 font-mono text-10 font-bold text-text-secondary">
                                {player.primary_position ?? '—'}
                              </span>
                              {otherPositions.slice(0, 3).map((code) => (
                                <span
                                  key={code}
                                  className="rounded-chip border border-dashed border-line-subtle px-1.5 py-0.5 font-mono text-10 text-text-muted"
                                >
                                  {code}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-11 tabular-nums text-text-primary">
                            {player.age ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-11 tabular-nums text-text-primary">
                            {player.ca ?? '—'}
                            <span className="text-text-muted"> / {player.pa ?? '—'}</span>
                          </td>
                          <td className="px-3 py-2.5">
                            {primaryEntry ? (
                              <div className="flex items-center gap-2">
                                <span className={`w-8 font-mono text-12 font-bold tabular-nums ${badgeToneFit(primaryEntry.score_0_20)}`}>
                                  {formatFit(primaryEntry.score_0_20)}
                                </span>
                                <span className="text-10 text-text-muted">
                                  {formatSourceLabel(primaryEntry.source)}
                                  {primaryEntry.source === 'editorial_position_score' ? '（回退）' : ''}
                                </span>
                              </div>
                            ) : (
                              <span className="text-11 text-text-muted">—</span>
                            )}
                          </td>
                          <td className="px-5 py-2.5 text-right">
                            {assignedSlot ? (
                              <span className="chip border-accent/35 bg-accent-subtle text-accent">
                                {slotPositionCode(assignedSlot)} · {slotDisplayName(assignedSlot)}
                              </span>
                            ) : selectedSlot ? (
                              <button
                                type="button"
                                className="rounded-control border border-line-strong bg-surface-1 px-2.5 py-1.5 text-10 font-semibold text-text-primary transition-colors hover:border-accent hover:text-accent"
                                data-testid={`squad-assign-${player.player_uid}`}
                                onClick={() =>
                                  handleAssignPlayer(selectedSlot.id, player.player_uid)
                                }
                              >
                                放入 {slotDisplayName(selectedSlot)}
                              </button>
                            ) : (
                              <span className="text-10 text-text-muted">未上场</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}

      {!club && !squadLoading && suggestions.length === 0 && importStatus === 'ready' ? (
        <div className="pt-4">
          <EmptyState
            title="当前存档中没有可检索的俱乐部"
            description="请先在「导入存档」导入一个包含俱乐部与球员的快照。"
          />
        </div>
      ) : null}

      <RoleReference catalog={catalog} />

      <FormationLibrary
        open={formationLibraryOpen}
        catalogFormations={catalog.formations}
        currentId={formation?.id ?? ''}
        onSelect={handleSelectFormation}
        onClose={() => setFormationLibraryOpen(false)}
      />
    </div>
  );
}

export default MyClubPage;
