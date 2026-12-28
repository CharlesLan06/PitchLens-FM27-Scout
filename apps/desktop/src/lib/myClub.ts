import type {
  FormationSlot,
  RoleFitEntry,
  SquadPlayer,
  TacticsCatalog,
  TacticsFormation,
  TacticsPhase,
} from '@shared/types';

export interface SlotPlan {
  playerUid: number | null;
  ipRole: string;
  oopRole: string;
}

export type Lineup = Record<string, SlotPlan>;

export interface FitBreakdown {
  position: number | null;
  ip: number | null;
  oop: number | null;
  combined: number | null;
  components: number;
}

export interface LineupSummary {
  filled: number;
  slots: number;
  combined: number | null;
  position: number | null;
  ip: number | null;
  oop: number | null;
}

export const MAX_TACTIC_SLOTS = 5;
export const MAX_TACTIC_SLOT_NAME_LENGTH = 24;

export interface TacticSlot {
  id: string;
  name: string;
  formationId: string;
  lineup: Lineup;
  phase: TacticsPhase;
}

export interface PersistedMyClubState {
  clubUid: number;
  clubName: string;
  /** Active slot mirrored for backwards compatibility with the v1 shape. */
  formationId: string;
  lineup: Lineup;
  phase: TacticsPhase;
  slots: TacticSlot[];
  activeSlotId: string;
}

/** Composite weights: position familiarity dominates, roles refine the pick. */
export const FIT_WEIGHTS = { position: 0.6, ip: 0.2, oop: 0.2 } as const;

export function positionScore(player: SquadPlayer, positionCode: string): number | null {
  const entry = player.position_fit[positionCode];
  if (!entry || entry.score_0_20 === null) return null;
  return entry.score_0_20;
}

export function roleScore(player: SquadPlayer, roleKey: string): number | null {
  const entry: RoleFitEntry | undefined = player.role_fit[roleKey];
  if (!entry || entry.score_0_20 === null) return null;
  return entry.score_0_20;
}

export function fitBreakdown(
  player: SquadPlayer,
  slot: FormationSlot,
  ipRole: string,
  oopRole: string,
): FitBreakdown {
  const position = positionScore(player, slot.position);
  const ip = roleScore(player, ipRole);
  const oop = roleScore(player, oopRole);
  const parts: Array<[number | null, number]> = [
    [position, FIT_WEIGHTS.position],
    [ip, FIT_WEIGHTS.ip],
    [oop, FIT_WEIGHTS.oop],
  ];
  let total = 0;
  let weight = 0;
  let components = 0;
  for (const [value, partWeight] of parts) {
    if (value === null) continue;
    total += value * partWeight;
    weight += partWeight;
    components += 1;
  }
  return {
    position,
    ip,
    oop,
    combined: weight > 0 ? total / weight : null,
    components,
  };
}

export function defaultLineup(formation: TacticsFormation): Lineup {
  const lineup: Lineup = {};
  for (const slot of formation.slots) {
    lineup[slot.id] = {
      playerUid: null,
      ipRole: slot.default_ip_role,
      oopRole: slot.default_oop_role,
    };
  }
  return lineup;
}

function normalisePlan(
  slot: FormationSlot,
  raw: Partial<SlotPlan> | undefined,
): SlotPlan {
  const ipRole =
    raw?.ipRole && slot.allowed_ip_roles.includes(raw.ipRole)
      ? raw.ipRole
      : slot.default_ip_role;
  const oopRole =
    raw?.oopRole && slot.allowed_oop_roles.includes(raw.oopRole)
      ? raw.oopRole
      : slot.default_oop_role;
  return {
    playerUid: typeof raw?.playerUid === 'number' ? raw.playerUid : null,
    ipRole,
    oopRole,
  };
}

/** Validate a persisted lineup against the current catalogue and squad. */
export function restoreLineup(
  formation: TacticsFormation,
  raw: unknown,
  squadUids: Set<number>,
): Lineup | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, Partial<SlotPlan>>;
  const lineup: Lineup = {};
  const used = new Set<number>();
  for (const slot of formation.slots) {
    const plan = normalisePlan(slot, source[slot.id]);
    if (plan.playerUid !== null) {
      if (!squadUids.has(plan.playerUid) || used.has(plan.playerUid)) {
        plan.playerUid = null;
      } else {
        used.add(plan.playerUid);
      }
    }
    lineup[slot.id] = plan;
  }
  return lineup;
}

/**
 * Neighbouring lines a player can slide into when their exact slot disappears
 * (e.g. a full-back tucking in as an outer centre-back in a back three).
 */
const NEIGHBOUR_GROUPS: Record<string, readonly string[]> = {
  GK: [],
  CB: ['FB', 'WB'],
  FB: ['WB', 'CB'],
  WB: ['FB', 'CB'],
  DM: ['CM'],
  CM: ['DM'],
  WM: ['WAM'],
  WAM: ['WM', 'AM'],
  AM: ['WAM'],
  ST: [],
};

/**
 * Move an existing XI onto a new formation. Players stay in the same slot id
 * first, then the same line and side, then the same line anywhere, and only
 * then slide to a neighbouring line, preferring their own flank. Role choices
 * survive only where the new slot still offers them.
 */
export function carryLineupToFormation(
  oldFormation: TacticsFormation | null,
  oldLineup: Lineup,
  newFormation: TacticsFormation,
): Lineup {
  const next = defaultLineup(newFormation);
  if (!oldFormation) return next;
  const newById = new Map(newFormation.slots.map((slot) => [slot.id, slot]));
  const assigned = new Set<number>();
  const placedSlots = new Set<string>();

  const place = (oldSlot: FormationSlot, target: FormationSlot) => {
    const plan = oldLineup[oldSlot.id];
    if (!plan || plan.playerUid === null || assigned.has(plan.playerUid)) return;
    const targetPlan = next[target.id];
    if (!targetPlan || targetPlan.playerUid !== null) return;
    next[target.id] = { ...targetPlan, playerUid: plan.playerUid };
    assigned.add(plan.playerUid);
    placedSlots.add(target.id);
  };

  // 1) identical slot id
  for (const oldSlot of oldFormation.slots) {
    const target = newById.get(oldSlot.id);
    if (target) place(oldSlot, target);
  }
  // 2) same line + same side
  for (const oldSlot of oldFormation.slots) {
    const candidates = newFormation.slots.filter(
      (slot) =>
        !placedSlots.has(slot.id) &&
        slot.slot_group === oldSlot.slot_group &&
        slot.side === oldSlot.side,
    );
    if (candidates[0]) place(oldSlot, candidates[0]);
  }
  // 3) same line, any side
  for (const oldSlot of oldFormation.slots) {
    const candidates = newFormation.slots.filter(
      (slot) => !placedSlots.has(slot.id) && slot.slot_group === oldSlot.slot_group,
    );
    if (candidates[0]) place(oldSlot, candidates[0]);
  }
  // 4) neighbouring line, same flank first
  for (const oldSlot of oldFormation.slots) {
    const neighbours = NEIGHBOUR_GROUPS[oldSlot.slot_group] ?? [];
    const free = newFormation.slots.filter(
      (slot) => !placedSlots.has(slot.id) && neighbours.includes(slot.slot_group),
    );
    const target = free.find((slot) => slot.side === oldSlot.side) ?? free[0];
    if (target) place(oldSlot, target);
  }

  // Carry role selections by identical slot id when still valid.
  for (const newSlot of newFormation.slots) {
    const oldPlan = oldLineup[newSlot.id];
    if (!oldPlan) continue;
    const target = next[newSlot.id];
    if (!target) continue;
    if (newSlot.allowed_ip_roles.includes(oldPlan.ipRole)) target.ipRole = oldPlan.ipRole;
    if (newSlot.allowed_oop_roles.includes(oldPlan.oopRole)) target.oopRole = oldPlan.oopRole;
  }
  return next;
}

/**
 * Hungarian algorithm for a rectangular matrix (rows <= columns), maximising
 * the total weight. Returns the chosen column index for each row, or -1.
 */
export function maxWeightAssignment(weights: number[][]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const m = weights[0]?.length ?? 0;
  if (m === 0) return Array.from({ length: n }, () => -1);
  if (n > m) throw new Error('maxWeightAssignment requires rows <= columns');

  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const p = new Array<number>(m + 1).fill(0);
  const way = new Array<number>(m + 1).fill(0);
  const EPS = 1e-9;

  for (let i = 1; i <= n; i += 1) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(m + 1).fill(Infinity);
    const used = new Array<boolean>(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0] ?? 0;
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j += 1) {
        if (used[j]) continue;
        const weight = weights[i0 - 1]?.[j - 1] ?? 0;
        const cur = -weight - (u[i0] ?? 0) - (v[j] ?? 0);
        if (cur < (minv[j] ?? Infinity) - EPS) {
          minv[j] = cur;
          way[j] = j0;
        }
        if ((minv[j] ?? Infinity) < delta - EPS) {
          delta = minv[j] ?? Infinity;
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j += 1) {
        if (used[j]) {
          u[p[j] ?? 0] = (u[p[j] ?? 0] ?? 0) + delta;
          v[j] = (v[j] ?? 0) - delta;
        } else {
          minv[j] = (minv[j] ?? Infinity) - delta;
        }
      }
      j0 = j1;
    } while ((p[j0] ?? 0) !== 0);

    do {
      const j1 = way[j0] ?? 0;
      p[j0] = p[j1] ?? 0;
      j0 = j1;
    } while (j0 !== 0);
  }

  const result = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j += 1) {
    const row = p[j] ?? 0;
    if (row > 0) result[row - 1] = j - 1;
  }
  return result;
}

/**
 * Choose the best XI for the current formation and role choices. Players with
 * no usable fit fall back to zero so they are only fielded when nobody better
 * is available (or to fill a short squad).
 */
export function autoPickLineup(
  formation: TacticsFormation,
  players: SquadPlayer[],
  current: Lineup,
): Lineup {
  const next: Lineup = {};
  for (const slot of formation.slots) {
    next[slot.id] = { ...(current[slot.id] ?? normalisePlan(slot, undefined)) };
  }
  if (players.length === 0) return next;
  const slots = formation.slots;
  const rows = slots.length;
  const cols = Math.max(rows, players.length);
  const weights: number[][] = [];
  for (const slot of slots) {
    const plan = next[slot.id]!;
    const row: number[] = [];
    for (let j = 0; j < cols; j += 1) {
      const player = players[j];
      if (!player) {
        row.push(0);
        continue;
      }
      const fit = fitBreakdown(player, slot, plan.ipRole, plan.oopRole).combined;
      row.push(fit ?? 0);
    }
    weights.push(row);
  }
  const assignment = maxWeightAssignment(weights);
  slots.forEach((slot, index) => {
    const col = assignment[index] ?? -1;
    const player = col >= 0 && col < players.length ? players[col] : undefined;
    next[slot.id] = { ...next[slot.id]!, playerUid: player ? player.player_uid : null };
  });
  return next;
}

export function candidateOrder(
  players: SquadPlayer[],
  slot: FormationSlot,
  ipRole: string,
  oopRole: string,
): Array<{ player: SquadPlayer; fit: FitBreakdown }> {
  return players
    .map((player) => ({ player, fit: fitBreakdown(player, slot, ipRole, oopRole) }))
    .sort((a, b) => {
      const fitA = a.fit.combined ?? -1;
      const fitB = b.fit.combined ?? -1;
      if (fitB !== fitA) return fitB - fitA;
      const caA = a.player.ca ?? -1;
      const caB = b.player.ca ?? -1;
      if (caB !== caA) return caB - caA;
      return (a.player.name ?? '').localeCompare(b.player.name ?? '');
    });
}

export function summariseLineup(
  formation: TacticsFormation,
  playersByUid: Map<number, SquadPlayer>,
  lineup: Lineup,
): LineupSummary {
  const values = { combined: [] as number[], position: [] as number[], ip: [] as number[], oop: [] as number[] };
  let filled = 0;
  for (const slot of formation.slots) {
    const plan = lineup[slot.id];
    if (!plan || plan.playerUid === null) continue;
    const player = playersByUid.get(plan.playerUid);
    if (!player) continue;
    filled += 1;
    const fit = fitBreakdown(player, slot, plan.ipRole, plan.oopRole);
    if (fit.combined !== null) values.combined.push(fit.combined);
    if (fit.position !== null) values.position.push(fit.position);
    if (fit.ip !== null) values.ip.push(fit.ip);
    if (fit.oop !== null) values.oop.push(fit.oop);
  }
  const average = (items: number[]): number | null =>
    items.length ? items.reduce((sum, value) => sum + value, 0) / items.length : null;
  return {
    filled,
    slots: formation.slots.length,
    combined: average(values.combined),
    position: average(values.position),
    ip: average(values.ip),
    oop: average(values.oop),
  };
}

export function formationById(catalog: TacticsCatalog, id: string): TacticsFormation | null {
  return catalog.formations.find((formation) => formation.id === id) ?? null;
}

export function initialFormation(catalog: TacticsCatalog): TacticsFormation {
  return (
    catalog.formations.find((formation) => formation.id === 'fm26_4_2_3_1_dm_wide') ??
    catalog.formations[0]!
  );
}

export function cloneLineup(lineup: Lineup): Lineup {
  const copy: Lineup = {};
  for (const [slotId, plan] of Object.entries(lineup)) {
    copy[slotId] = { ...plan };
  }
  return copy;
}

export function nextTacticSlotId(slots: readonly TacticSlot[]): string {
  const ids = new Set(slots.map((slot) => slot.id));
  let max = 0;
  for (const slot of slots) {
    const match = /^tactic-(\d+)$/.exec(slot.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  let next = max + 1;
  while (ids.has(`tactic-${next}`)) next += 1;
  return `tactic-${next}`;
}

export function nextTacticSlotName(slots: readonly TacticSlot[]): string {
  const names = new Set(slots.map((slot) => slot.name.trim()));
  let max = 0;
  for (const name of names) {
    const match = /^阵型\s*(\d+)$/.exec(name);
    if (match) max = Math.max(max, Number(match[1]));
  }
  for (const slot of slots) {
    const match = /^tactic-(\d+)$/.exec(slot.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  let next = max + 1;
  while (names.has(`阵型 ${next}`)) next += 1;
  return `阵型 ${next}`;
}

export function duplicateTacticSlotName(name: string, slots: readonly TacticSlot[]): string {
  const names = new Set(slots.map((slot) => slot.name.trim()));
  const base = name.trim() || '阵型';
  const first = `${base} 副本`;
  if (!names.has(first) && first.length <= MAX_TACTIC_SLOT_NAME_LENGTH) return first;
  let suffix = 2;
  let candidate = first;
  while (names.has(candidate) || candidate.length > MAX_TACTIC_SLOT_NAME_LENGTH) {
    const tail = ` 副本 ${suffix}`;
    candidate = `${base.slice(0, MAX_TACTIC_SLOT_NAME_LENGTH - tail.length)}${tail}`;
    suffix += 1;
  }
  return candidate;
}

export function createTacticSlot(
  id: string,
  name: string,
  formation: TacticsFormation,
  squad: SquadPlayer[],
  phase: TacticsPhase = 'in_possession',
): TacticSlot {
  return {
    id,
    name: name.trim().slice(0, MAX_TACTIC_SLOT_NAME_LENGTH) || '阵型',
    formationId: formation.id,
    lineup: autoPickLineup(formation, squad, defaultLineup(formation)),
    phase,
  };
}

/** Validate persisted slots against the current catalogue and squad. */
export function restoreTacticSlots(
  rawSlots: readonly TacticSlot[],
  catalog: TacticsCatalog,
  squad: SquadPlayer[],
): TacticSlot[] {
  const uids = new Set(squad.map((player) => player.player_uid));
  const seenIds = new Set<string>();
  const restored: TacticSlot[] = [];
  for (const raw of rawSlots) {
    if (restored.length >= MAX_TACTIC_SLOTS) break;
    if (!raw || typeof raw !== 'object' || typeof raw.formationId !== 'string') continue;
    let id =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `tactic-${restored.length + 1}`;
    if (seenIds.has(id)) {
      let suffix = 2;
      while (seenIds.has(`${id}-${suffix}`)) suffix += 1;
      id = `${id}-${suffix}`;
    }
    seenIds.add(id);
    const formation = formationById(catalog, raw.formationId) ?? initialFormation(catalog);
    const lineup =
      restoreLineup(formation, raw.lineup, uids) ??
      autoPickLineup(formation, squad, defaultLineup(formation));
    const trimmed =
      typeof raw.name === 'string'
        ? raw.name.trim().slice(0, MAX_TACTIC_SLOT_NAME_LENGTH)
        : '';
    restored.push({
      id,
      name: trimmed || `阵型 ${restored.length + 1}`,
      formationId: formation.id,
      lineup,
      phase: raw.phase === 'out_of_possession' ? 'out_of_possession' : 'in_possession',
    });
  }
  if (restored.length === 0) {
    const fallback = initialFormation(catalog);
    restored.push(createTacticSlot('tactic-1', '阵型 1', fallback, squad));
  }
  return restored;
}

const STORAGE_PREFIX = 'pitchlens.myclub.v1:';

function persistedPhase(value: unknown): TacticsPhase {
  return value === 'out_of_possession' ? 'out_of_possession' : 'in_possession';
}

function persistedLineup(value: unknown): Lineup {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Lineup)
    : {};
}

export function loadPersistedState(importId: string): PersistedMyClubState | null {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${importId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedMyClubState> & { slots?: unknown };
    if (
      typeof parsed.clubUid !== 'number' ||
      typeof parsed.clubName !== 'string' ||
      typeof parsed.formationId !== 'string'
    ) {
      return null;
    }
    const slots: TacticSlot[] = [];
    if (Array.isArray(parsed.slots)) {
      for (const item of parsed.slots) {
        if (slots.length >= MAX_TACTIC_SLOTS) break;
        if (!item || typeof item !== 'object') continue;
        const record = item as Partial<Record<keyof TacticSlot, unknown>>;
        if (typeof record.formationId !== 'string' || !record.formationId) continue;
        slots.push({
          id:
            typeof record.id === 'string' && record.id.trim()
              ? record.id.trim()
              : `tactic-${slots.length + 1}`,
          name: typeof record.name === 'string' ? record.name : '',
          formationId: record.formationId,
          lineup: persistedLineup(record.lineup),
          phase: persistedPhase(record.phase),
        });
      }
    }
    if (slots.length === 0) {
      slots.push({
        id: 'tactic-1',
        name: '阵型 1',
        formationId: parsed.formationId,
        lineup: persistedLineup(parsed.lineup),
        phase: persistedPhase(parsed.phase),
      });
    }
    const activeSlotId =
      typeof parsed.activeSlotId === 'string' &&
      slots.some((slot) => slot.id === parsed.activeSlotId)
        ? parsed.activeSlotId
        : slots[0]!.id;
    const active = slots.find((slot) => slot.id === activeSlotId) ?? slots[0]!;
    return {
      clubUid: parsed.clubUid,
      clubName: parsed.clubName,
      formationId: active.formationId,
      lineup: active.lineup,
      phase: active.phase,
      slots,
      activeSlotId: active.id,
    };
  } catch {
    return null;
  }
}

export function savePersistedState(importId: string, state: PersistedMyClubState): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${importId}`, JSON.stringify(state));
  } catch {
    // Storage may be unavailable or full; the board still works in-memory.
  }
}
