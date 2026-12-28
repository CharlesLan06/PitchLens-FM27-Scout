/** Wire types shared by the Electron main process, preload, and renderer. */

export type FieldStatus = 'verified' | 'unconfirmed' | 'missing' | 'not_applicable';
export type ContractValueState = 'ok' | 'unset' | 'placeholder' | 'zero';
export type ImportStatus = 'running' | 'ready' | 'failed';
export type PositionGroup = 'goalkeeper' | 'defender' | 'midfielder' | 'attacker' | 'unknown';

export const FIELD_STATUSES: FieldStatus[] = [
  'verified',
  'unconfirmed',
  'missing',
  'not_applicable',
];

export const POSITION_CODES = [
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
] as const;

export type PositionCode = (typeof POSITION_CODES)[number];

export const POSITION_GROUPS: PositionGroup[] = [
  'goalkeeper',
  'defender',
  'midfielder',
  'attacker',
  'unknown',
];

/** Where a `verified` field's evidence comes from. Never a fifth status. */
export type VerificationSource =
  | 'fmsave_verified'
  | 'manual_spotcheck'
  | 'inherited_build'
  | 'user_override';

/**
 * Optional provenance attached to a verified field (or quality row). It is
 * additive information: `status` stays one of the four FieldStatus values.
 */
export interface FieldProvenance {
  verification_source?: VerificationSource | null;
  verification_label?: string | null;
  evidence_ref?: string | null;
  inherited_from_build?: string | null;
}

export interface FieldValue<T = unknown> extends FieldProvenance {
  value: T | null;
  status: FieldStatus;
  note: string | null;
  /** Sentinel state for contract.value: placeholder = not for sale, etc. */
  value_state?: ContractValueState | null;
}

export interface NationView {
  nation_id: number | null;
  name: string | null;
  label: string;
  status: FieldStatus;
  note: string | null;
}

export interface ClubView {
  club_uid: number | null;
  name: string | null;
}

export interface PositionView {
  primary: string | null;
  group: PositionGroup | null;
}

export interface AbilityRef {
  ca: number | null;
  pa: number | null;
  status: FieldStatus;
}

export interface ImportCounts {
  players: number;
  clubs: number;
  nations: number;
  snapshots: number;
  field_quality_rows: number;
}

export interface QualitySummary {
  verified: number;
  unconfirmed: number;
  missing: number;
  not_applicable: number;
}

export interface QualityFieldRow extends FieldProvenance {
  entity_type: 'player' | 'club' | 'nation' | 'section';
  field_name: string;
  status: FieldStatus;
  note: string | null;
  field_signature?: string | null;
}

export interface SignatureChangedField {
  field_key: string;
  note: string | null;
  evidence_ref: string | null;
}

export interface QualityFieldsParams {
  importId: string;
  status: FieldStatus;
  limit?: number;
  offset?: number;
}

export interface QualityFieldsResult {
  import_id: string;
  scope: 'registry';
  status: FieldStatus;
  total: number;
  limit: number;
  offset: number;
  items: QualityFieldRow[];
}

export interface ImportTimings {
  copy_ms: number;
  detect_ms: number;
  nations_ms: number;
  clubs_ms: number;
  players_ms: number;
  finalize_ms: number;
  total_ms: number;
}

export interface SaveImport {
  id: string;
  file_hash: string;
  file_name: string;
  file_size_bytes: number | null;
  game_version: string;
  build: string | null;
  build_number: number | null;
  known_build: boolean;
  is_experimental: boolean;
  status: ImportStatus;
  started_at: string;
  completed_at: string | null;
  error_message: string | null;
  fmsave_version: string | null;
  adapter_version: string | null;
  game_date: string | null;
  db_version: string | null;
  counts: ImportCounts;
  quality: QualitySummary;
  timings: ImportTimings;
  peak_memory_bytes: number | null;
  warnings: string[];
  duplicate: boolean;
}

export interface SaveListResponse {
  imports: SaveImport[];
  count: number;
}

export interface SaveDeleteParams {
  importId: string;
}

export interface SaveDeleteRemoved {
  players: number;
  clubs: number;
  nations: number;
  snapshots: number;
  field_quality_rows: number;
}

export interface SaveDeleteResult {
  import_id: string;
  deleted: boolean;
  removed: SaveDeleteRemoved;
  preserved: string[];
}

export interface DatasetSummary {
  import_id: string;
  counts: ImportCounts;
  quality: QualitySummary;
  quality_field_registry: QualitySummary;
  /** Additional provenance distribution for verified registry rows. */
  verification_sources?: Partial<Record<VerificationSource, number>>;
  verification_source_labels?: Partial<Record<VerificationSource, string>>;
  signature_changed_fields?: SignatureChangedField[];
  snapshot_quality: Record<string, number>;
  field_quality_by_entity: Record<string, Record<string, number>>;
  age: { min: number | null; avg: number | null; max: number | null };
  ability: {
    ca_available: number;
    pa_available: number;
    ca_avg: number | null;
    pa_avg: number | null;
  };
  nations: { total: number; named: number; unnamed: number };
  timings: ImportTimings;
  warnings: string[];
}

export interface PlayerListItem {
  player_uid: number;
  name: string | null;
  age: number | null;
  nation: NationView;
  club: ClubView;
  position: PositionView;
  ability: AbilityRef;
  quality_status: FieldStatus;
}

export interface PlayerSearchResult {
  import_id: string;
  total: number;
  page: number;
  page_size: number;
  page_count: number;
  items: PlayerListItem[];
  elapsed_ms: number;
  warnings: string[];
}

export interface PlayerDetail {
  player_uid: number;
  unique_id: number | null;
  import_id: string;
  name: string | null;
  age: number | null;
  nation: NationView;
  club: ClubView;
  positions: Record<string, FieldValue>;
  attributes: Record<string, FieldValue<number>>;
  position_scores?: PositionFitScore[];
  ability: Record<string, FieldValue>;
  contract: Record<string, FieldValue> | null;
  contract_status: FieldStatus;
  data_quality: Record<string, unknown>;
  missing_fields: string[];
  unverified_fields: string[];
  warnings: string[];
}

export interface ExportResult {
  path: string;
  file_name: string;
  format: 'csv' | 'xlsx';
  row_count: number;
  size_bytes: number;
  columns: string[];
  include_attributes: boolean;
  elapsed_ms: number;
  import_id: string;
}

export type SortField =
  | 'name'
  | 'age'
  | 'ca'
  | 'pa'
  | 'club_name'
  | 'primary_position'
  | 'player_uid';

export interface PlayerFilters {
  importId?: string;
  query?: string;
  ageMin?: number;
  ageMax?: number;
  nationIds?: number[];
  nationName?: string;
  clubIds?: number[];
  clubName?: string;
  positions?: PositionCode[];
  positionGroups?: PositionGroup[];
  caMin?: number;
  caMax?: number;
  paMin?: number;
  paMax?: number;
}

export interface PlayerSearchParams extends PlayerFilters {
  page?: number;
  pageSize?: number;
  sortBy?: SortField;
  sortDir?: 'asc' | 'desc';
}

export interface PlayerGetParams {
  playerUid: number;
  importId?: string;
}

export interface ExportParams extends PlayerFilters {
  playerUids?: number[];
  includeAttributes?: boolean;
}

export interface ImportProgress {
  requestId: string;
  stage: string;
  percent: number;
}

// ---------------------------------------------------------------------------
// player.compare
// ---------------------------------------------------------------------------

export interface ComparisonPlayerHead {
  player_uid: number;
  name: string | null;
  age: number | null;
  nation_label: string | null;
  club_name: string | null;
  primary_position: string | null;
}

export interface ComparisonMetricRow {
  key: string;
  label: string;
  group: string;
  unit: string;
  values: Record<string, number | null>;
  statuses: Record<string, FieldStatus>;
  baseline_deltas: Record<string, number | null>;
  min_value: number | null;
  max_value: number | null;
  mean: number | null;
  ranks: Record<string, number>;
  spread: number | null;
  leader_uids: number[];
  low_uids: number[];
}

/** Backend-defined grouping in canonical display order. */
export interface ComparisonAttributeGroup {
  id: string;
  metrics: string[];
}

/** Backend-computed editorial position fit; never an official game rating. */
export interface PositionFitScore {
  code: string;
  name: string;
  description: string;
  score_0_20: number | null;
  score_0_100: number | null;
  coverage: number;
  status: FieldStatus;
  missing: string[];
  unconfirmed: string[];
  not_applicable: string[];
  weights: Record<string, number>;
  source: string;
  basis: string;
}

export interface ComparisonAbilityRow {
  ca: FieldValue<number>;
  pa: FieldValue<number>;
  snapshot_quality: FieldStatus;
}

export interface WeightingInfo {
  source: 'equal' | 'custom' | 'role_profile';
  profile_code: string | null;
  weights: Record<string, number>;
}

export interface ScoreContribution {
  attribute: string;
  weight: number;
  value: number;
  points: number;
}

export interface WeightedScore {
  score_0_20: number | null;
  score_0_100: number | null;
  coverage: number;
  contributions: ScoreContribution[];
  missing: string[];
}

export interface ComparisonResult {
  players: ComparisonPlayerHead[];
  baseline_uid: number;
  metrics: ComparisonMetricRow[];
  attribute_groups: ComparisonAttributeGroup[];
  ability: Record<string, ComparisonAbilityRow>;
  weighting: WeightingInfo;
  scores: Record<string, WeightedScore>;
  position_scores?: Record<string, PositionFitScore[]>;
  missing_fields: Record<string, string[]>;
  unverified_fields: Record<string, string[]>;
  warnings: string[];
  elapsed_ms: number;
}

export interface ComparisonParams {
  playerUids: number[];
  importId?: string;
  weights?: Record<string, number>;
  roleProfile?: string;
  includeAbility?: boolean;
}

// ---------------------------------------------------------------------------
// comparison presets
// ---------------------------------------------------------------------------

export interface ComparisonPreset {
  id: string;
  name: string;
  description: string | null;
  player_uids: number[];
  weights: Record<string, number> | null;
  role_profile: string | null;
  save_import_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PresetListResponse {
  presets: ComparisonPreset[];
  count: number;
}

export interface PresetSaveParams {
  presetId?: string;
  name: string;
  description?: string;
  playerUids: number[];
  weights?: Record<string, number>;
  roleProfile?: string | null;
  saveImportId?: string | null;
}

export interface PresetDeleteParams {
  presetId: string;
}

// ---------------------------------------------------------------------------
// role profiles
// ---------------------------------------------------------------------------

export interface RoleProfile {
  code: string;
  name: string;
  description: string;
  weights: Record<string, number>;
  source: string;
  license: string;
  builtin: boolean;
}

export interface RoleListResponse {
  profiles: RoleProfile[];
}

export interface PlayerRoleScore {
  player_uid: number;
  name: string | null;
  role_code: string;
  score_0_20: number | null;
  score_0_100: number | null;
  coverage: number;
  contributions: ScoreContribution[];
  missing: string[];
}

export interface RoleScoreResult {
  role: RoleProfile;
  scores: PlayerRoleScore[];
  elapsed_ms: number;
}

export interface RoleScoreParams {
  playerUids: number[];
  roleCode: string;
  importId?: string;
  weights?: Record<string, number>;
}

// ---------------------------------------------------------------------------
// tactics catalogue / My Club
// ---------------------------------------------------------------------------

export type TacticsPhase = 'in_possession' | 'out_of_possession';

export interface TacticsPosition {
  code: string;
  name: string;
  name_zh: string;
  line: string;
  group: PositionGroup;
  slot_group: string | null;
  slot_group_label: string | null;
  in_formation: boolean;
  description: string;
}

export interface TacticsRole {
  key: string;
  name: string;
  name_zh: string;
  short_zh: string;
  phase: TacticsPhase;
  phase_label: string;
  group: string;
  group_label: string;
  slots: string[];
  slot_labels: string[];
  side: 'any' | 'wide';
  requires: string | null;
  descriptor: string | null;
  alias: string | null;
  tags: string[];
  description: string;
}

export interface FormationSlot {
  id: string;
  position: string;
  slot_group: string;
  slot_group_label: string;
  side: 'left' | 'center' | 'right';
  line: string;
  x: number;
  y: number;
  default_ip_role: string;
  default_oop_role: string;
  allowed_ip_roles: string[];
  allowed_oop_roles: string[];
}

export interface TacticsFormation {
  id: string;
  name: string;
  subtitle: string;
  family: 'fm26' | 'classic';
  family_label: string;
  description: string;
  shape: Record<string, number>;
  slots: FormationSlot[];
}

export interface TacticsCatalogMeta {
  position_count: number;
  formation_position_count: number;
  legacy_positions: string[];
  ip_role_count: number;
  oop_role_count: number;
  role_count: number;
  fm26_formation_count: number;
  classic_formation_count: number;
  formation_count: number;
  model: string;
  role_source: string;
  scoring_note: string;
  duties_note: string;
}

export interface TacticsCatalog {
  positions: TacticsPosition[];
  slot_groups: Array<{ id: string; label: string }>;
  roles: TacticsRole[];
  formations: TacticsFormation[];
  meta: TacticsCatalogMeta;
}

export interface ClubSearchMatch {
  club_uid: number;
  name: string;
  short_name: string | null;
  player_count: number;
}

export interface ClubSearchResult {
  import_id: string;
  query: string;
  count: number;
  matches: ClubSearchMatch[];
}

export interface ClubSearchParams {
  query?: string;
  importId?: string;
  limit?: number;
}

export interface ClubSquadParams {
  clubUid?: number;
  clubName?: string;
  importId?: string;
}

export interface ClubSquadClub {
  club_uid: number;
  name: string;
  short_name: string | null;
  reputation: number | null;
  last_league_position: number | null;
  player_count: number;
}

export interface PositionFitEntry {
  code: string;
  score_0_20: number | null;
  score_0_100: number | null;
  source: 'save_position_rating' | 'editorial_position_score' | 'missing';
  status: FieldStatus;
  raw_rating: number | null;
  editorial_score_0_20: number | null;
  natural: boolean;
  accomplished: boolean;
  missing_count: number;
}

export interface RoleFitEntry {
  score_0_20: number | null;
  score_0_100: number | null;
  coverage: number;
  status: FieldStatus;
  missing_count: number;
  unconfirmed_count: number;
  source: string;
}

export interface SquadPlayer {
  player_uid: number;
  name: string | null;
  age: number | null;
  nation_id: number | null;
  nation_label: string;
  nation_status: FieldStatus;
  primary_position: string | null;
  position_group: PositionGroup | null;
  natural_positions: string[];
  accomplished_positions: string[];
  ca: number | null;
  pa: number | null;
  ability_status: FieldStatus;
  quality_status: FieldStatus;
  contract_end_date: string | null;
  position_fit: Record<string, PositionFitEntry>;
  role_fit: Record<string, RoleFitEntry>;
  attributes_missing_count: number;
}

export interface ClubSquadResult {
  import_id: string;
  club: ClubSquadClub;
  players: SquadPlayer[];
  warnings: string[];
}

export interface IpcError {
  code: string;
  message: string;
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: IpcError };

export interface PitchLensApi {
  save: {
    import(): Promise<IpcResult<SaveImport>>;
    list(limit?: number): Promise<IpcResult<SaveListResponse>>;
    summary(importId?: string): Promise<IpcResult<DatasetSummary>>;
    qualityFields(params: QualityFieldsParams): Promise<IpcResult<QualityFieldsResult>>;
    delete(params: SaveDeleteParams): Promise<IpcResult<SaveDeleteResult>>;
    onImportProgress(listener: (progress: ImportProgress) => void): () => void;
  };
  player: {
    search(params: PlayerSearchParams): Promise<IpcResult<PlayerSearchResult>>;
    get(params: PlayerGetParams): Promise<IpcResult<PlayerDetail>>;
    compare(params: ComparisonParams): Promise<IpcResult<ComparisonResult>>;
  };
  comparisonPreset: {
    save(params: PresetSaveParams): Promise<IpcResult<ComparisonPreset>>;
    list(): Promise<IpcResult<PresetListResponse>>;
    delete(params: PresetDeleteParams): Promise<IpcResult<{ preset_id: string; deleted: boolean }>>;
  };
  role: {
    list(): Promise<IpcResult<RoleListResponse>>;
    score(params: RoleScoreParams): Promise<IpcResult<RoleScoreResult>>;
  };
  tactics: {
    catalog(): Promise<IpcResult<TacticsCatalog>>;
  };
  club: {
    search(params: ClubSearchParams): Promise<IpcResult<ClubSearchResult>>;
    squad(params: ClubSquadParams): Promise<IpcResult<ClubSquadResult>>;
  };
  export: {
    playersCsv(params: ExportParams): Promise<IpcResult<ExportResult>>;
    playersXlsx(params: ExportParams): Promise<IpcResult<ExportResult>>;
  };
}

declare global {
  interface Window {
    pitchlens: PitchLensApi;
  }
}
