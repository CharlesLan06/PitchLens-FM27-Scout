import type { PlayerFilters, PositionCode } from '@shared/types';

/**
 * In-session persistence for the player library view.
 *
 * The library is unmounted whenever the user opens a player profile, the
 * comparison view, settings, or switches pages.  Keeping the filter draft,
 * applied filters and table controls in sessionStorage (keyed per import) makes
 * "open profile → back", sidebar navigation and a renderer refresh restore the
 * exact same query, results page, sort order and hidden columns.  No network or
 * backend state is involved; a fresh app window starts with an empty state.
 */

export interface FilterDraft {
  query: string;
  ageMin: string;
  ageMax: string;
  caMin: string;
  caMax: string;
  paMin: string;
  paMax: string;
  club: string;
  nation: string;
  positions: PositionCode[];
}

export interface AppliedFilters extends PlayerFilters {
  nationLabel?: string;
}

export interface LibrarySort {
  id: string;
  desc: boolean;
}

export interface PlayerLibraryState {
  draft: FilterDraft;
  applied: AppliedFilters;
  page: number;
  pageSize: number;
  sorting: LibrarySort[];
  columnVisibility: Record<string, boolean>;
  filtersOpen: boolean;
}

export const EMPTY_DRAFT: FilterDraft = {
  query: '',
  ageMin: '',
  ageMax: '',
  caMin: '',
  caMax: '',
  paMin: '',
  paMax: '',
  club: '',
  nation: '',
  positions: [],
};

const STORAGE_PREFIX = 'pitchlens.playerLibrary.v1.';

const POSITION_CODES = new Set<string>([
  'GK',
  'SW',
  'DL',
  'DC',
  'DR',
  'DM',
  'ML',
  'MC',
  'MR',
  'AML',
  'AMC',
  'AMR',
  'STC',
  'WBL',
  'WBR',
]);

const SORTABLE_IDS = new Set<string>([
  'name',
  'age',
  'ca',
  'pa',
  'club_name',
  'primary_position',
]);

const PAGE_SIZES = new Set<number>([25, 50, 100, 200]);

function storageKey(importId: string): string {
  return `${STORAGE_PREFIX}${importId}`;
}

function getStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

function isOptionalNumber(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value));
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function parseDraft(value: unknown): FilterDraft | null {
  if (!isRecord(value)) return null;
  const positions = value.positions;
  if (
    !Array.isArray(positions) ||
    positions.some((item) => typeof item !== 'string' || !POSITION_CODES.has(item))
  ) {
    return null;
  }
  return {
    query: asString(value.query),
    ageMin: asString(value.ageMin),
    ageMax: asString(value.ageMax),
    caMin: asString(value.caMin),
    caMax: asString(value.caMax),
    paMin: asString(value.paMin),
    paMax: asString(value.paMax),
    club: asString(value.club),
    nation: asString(value.nation),
    positions: positions as PositionCode[],
  };
}

function parseApplied(value: unknown): AppliedFilters | null {
  if (!isRecord(value)) return null;
  if (
    !isOptionalString(value.query) ||
    !isOptionalNumber(value.ageMin) ||
    !isOptionalNumber(value.ageMax) ||
    !isOptionalNumber(value.caMin) ||
    !isOptionalNumber(value.caMax) ||
    !isOptionalNumber(value.paMin) ||
    !isOptionalNumber(value.paMax) ||
    !isOptionalString(value.nationName) ||
    !isOptionalString(value.clubName) ||
    !isOptionalString(value.nationLabel)
  ) {
    return null;
  }
  if (
    value.nationIds !== undefined &&
    (!Array.isArray(value.nationIds) ||
      value.nationIds.some((id) => typeof id !== 'number' || !Number.isInteger(id)))
  ) {
    return null;
  }
  if (
    value.clubIds !== undefined &&
    (!Array.isArray(value.clubIds) ||
      value.clubIds.some((id) => typeof id !== 'number' || !Number.isInteger(id)))
  ) {
    return null;
  }
  if (
    value.positions !== undefined &&
    (!Array.isArray(value.positions) ||
      value.positions.some((item) => typeof item !== 'string' || !POSITION_CODES.has(item)))
  ) {
    return null;
  }
  if (
    value.positionGroups !== undefined &&
    (!Array.isArray(value.positionGroups) ||
      value.positionGroups.some((item) => typeof item !== 'string'))
  ) {
    return null;
  }
  const applied: AppliedFilters = {};
  if (value.query !== undefined) applied.query = value.query;
  if (value.ageMin !== undefined) applied.ageMin = value.ageMin;
  if (value.ageMax !== undefined) applied.ageMax = value.ageMax;
  if (value.caMin !== undefined) applied.caMin = value.caMin;
  if (value.caMax !== undefined) applied.caMax = value.caMax;
  if (value.paMin !== undefined) applied.paMin = value.paMin;
  if (value.paMax !== undefined) applied.paMax = value.paMax;
  if (value.nationIds !== undefined) applied.nationIds = value.nationIds as number[];
  if (value.nationName !== undefined) applied.nationName = value.nationName;
  if (value.clubIds !== undefined) applied.clubIds = value.clubIds as number[];
  if (value.clubName !== undefined) applied.clubName = value.clubName;
  if (value.positions !== undefined) applied.positions = value.positions as PositionCode[];
  if (value.positionGroups !== undefined) {
    applied.positionGroups = value.positionGroups as NonNullable<PlayerFilters['positionGroups']>;
  }
  if (value.nationLabel !== undefined) applied.nationLabel = value.nationLabel;
  return applied;
}

function parseSorting(value: unknown): LibrarySort[] | null {
  if (!Array.isArray(value)) return null;
  if (value.length > 1) return null;
  const result: LibrarySort[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.desc !== 'boolean') {
      return null;
    }
    if (!SORTABLE_IDS.has(item.id)) return null;
    result.push({ id: item.id, desc: item.desc });
  }
  return result;
}

function parseVisibility(value: unknown): Record<string, boolean> | null {
  if (!isRecord(value)) return null;
  const visibility: Record<string, boolean> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== 'boolean') return null;
    visibility[key] = entry;
  }
  return visibility;
}

export function loadPlayerLibraryState(importId: string): PlayerLibraryState | null {
  const storage = getStorage();
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(storageKey(importId));
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const draft = parseDraft(parsed.draft);
  const applied = parseApplied(parsed.applied);
  const sorting = parseSorting(parsed.sorting);
  const columnVisibility = parseVisibility(parsed.columnVisibility);
  if (!draft || !applied || !sorting || !columnVisibility) return null;
  const page = parsed.page;
  const pageSize = parsed.pageSize;
  if (typeof page !== 'number' || !Number.isInteger(page) || page < 1) return null;
  if (typeof pageSize !== 'number' || !PAGE_SIZES.has(pageSize)) return null;
  if (typeof parsed.filtersOpen !== 'boolean') return null;
  return {
    draft,
    applied,
    page,
    pageSize,
    sorting,
    columnVisibility,
    filtersOpen: parsed.filtersOpen,
  };
}

export function savePlayerLibraryState(importId: string, state: PlayerLibraryState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(storageKey(importId), JSON.stringify(state));
  } catch {
    // Session storage can be disabled or full; persistence is best-effort and
    // must never break filtering itself.
  }
}

export function clearPlayerLibraryState(importId: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(storageKey(importId));
  } catch {
    // ignore
  }
}
