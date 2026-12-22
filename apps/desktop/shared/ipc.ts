import { z } from 'zod';
import { CA_PA_MAX } from './constants';
import {
  FIELD_STATUSES,
  POSITION_CODES,
  POSITION_GROUPS,
  type ClubSearchParams,
  type ClubSquadParams,
  type ExportParams,
  type FieldStatus,
  type PlayerSearchParams,
  type PositionCode,
  type PositionGroup,
} from './types';

export const importIdSchema = z.string().min(1).max(64);
export const positiveIntSchema = z.number().int().positive();

export const importProgressSchema = z.object({
  requestId: z.string().min(1),
  stage: z.string().min(1),
  percent: z.number().min(0).max(100),
});

const fieldStatusSchema = z.enum(FIELD_STATUSES as [FieldStatus, ...FieldStatus[]]);
const positionGroupSchema = z.enum(POSITION_GROUPS as [PositionGroup, ...PositionGroup[]]);
const positionCodeSchema = z.enum(POSITION_CODES as unknown as [PositionCode, ...PositionCode[]]);

export const fieldValueSchema = z
  .object({
    value: z
      .union([
        z.string(),
        z.number(),
        z.boolean(),
        z.array(z.unknown()),
        z.record(z.unknown()),
      ])
      .nullable(),
    status: fieldStatusSchema,
    note: z.string().nullable(),
  })
  .passthrough();

export const numericFieldValueSchema = z
  .object({
    value: z.number().nullable(),
    status: fieldStatusSchema,
    note: z.string().nullable(),
  })
  .passthrough();

export const nationViewSchema = z
  .object({
    nation_id: z.number().int().nullable(),
    name: z.string().nullable(),
    label: z.string(),
    status: fieldStatusSchema,
    note: z.string().nullable(),
  })
  .passthrough();

export const clubViewSchema = z
  .object({ club_uid: z.number().int().nullable(), name: z.string().nullable() })
  .passthrough();

export const positionViewSchema = z
  .object({ primary: z.string().nullable(), group: positionGroupSchema.nullable() })
  .passthrough();

export const abilityRefSchema = z
  .object({
    ca: z.number().nullable(),
    pa: z.number().nullable(),
    status: fieldStatusSchema,
  })
  .passthrough();

export const playerListItemSchema = z
  .object({
    player_uid: z.number().int(),
    name: z.string().nullable(),
    age: z.number().int().nullable(),
    nation: nationViewSchema,
    club: clubViewSchema,
    position: positionViewSchema,
    ability: abilityRefSchema,
    quality_status: fieldStatusSchema,
  })
  .passthrough();

export const playerSearchResultSchema = z
  .object({
    import_id: importIdSchema,
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
    page_count: z.number().int().nonnegative(),
    items: z.array(playerListItemSchema),
    elapsed_ms: z.number().nonnegative(),
    warnings: z.array(z.string()),
  })
  .passthrough();

export const positionFitScoreSchema = z
  .object({
    code: z.string(),
    name: z.string(),
    description: z.string(),
    score_0_20: z.number().nullable(),
    score_0_100: z.number().nullable(),
    coverage: z.number(),
    status: fieldStatusSchema,
    missing: z.array(z.string()),
    unconfirmed: z.array(z.string()),
    not_applicable: z.array(z.string()),
    weights: z.record(z.number()),
    source: z.string(),
    basis: z.string(),
  })
  .passthrough();

export const playerDetailSchema = z
  .object({
    player_uid: z.number().int(),
    unique_id: z.number().int().nullable(),
    import_id: importIdSchema,
    name: z.string().nullable(),
    age: z.number().int().nullable(),
    nation: nationViewSchema,
    club: clubViewSchema,
    positions: z.record(fieldValueSchema),
    attributes: z.record(numericFieldValueSchema),
    position_scores: z.array(positionFitScoreSchema).optional(),
    ability: z.record(fieldValueSchema),
    contract: z.record(fieldValueSchema).nullable(),
    contract_status: fieldStatusSchema,
    data_quality: z.record(z.unknown()),
    missing_fields: z.array(z.string()),
    unverified_fields: z.array(z.string()),
    warnings: z.array(z.string()),
  })
  .passthrough();

export const importCountsSchema = z.object({
  players: z.number().int().nonnegative(),
  clubs: z.number().int().nonnegative(),
  nations: z.number().int().nonnegative(),
  snapshots: z.number().int().nonnegative(),
  field_quality_rows: z.number().int().nonnegative(),
});

export const qualitySummarySchema = z.object({
  verified: z.number().int().nonnegative(),
  unconfirmed: z.number().int().nonnegative(),
  missing: z.number().int().nonnegative(),
  not_applicable: z.number().int().nonnegative(),
});

export const importTimingsSchema = z.object({
  copy_ms: z.number().nonnegative(),
  detect_ms: z.number().nonnegative(),
  nations_ms: z.number().nonnegative(),
  clubs_ms: z.number().nonnegative(),
  players_ms: z.number().nonnegative(),
  finalize_ms: z.number().nonnegative(),
  total_ms: z.number().nonnegative(),
});

export const saveImportSchema = z
  .object({
    id: importIdSchema,
    file_hash: z.string(),
    file_name: z.string(),
    file_size_bytes: z.number().int().nullable(),
    game_version: z.string(),
    build: z.string().nullable(),
    build_number: z.number().int().nullable(),
    known_build: z.boolean(),
    is_experimental: z.boolean(),
    status: z.enum(['running', 'ready', 'failed']),
    started_at: z.string(),
    completed_at: z.string().nullable(),
    error_message: z.string().nullable(),
    fmsave_version: z.string().nullable(),
    adapter_version: z.string().nullable(),
    game_date: z.string().nullable(),
    db_version: z.string().nullable(),
    counts: importCountsSchema,
    quality: qualitySummarySchema,
    timings: importTimingsSchema,
    peak_memory_bytes: z.number().int().nullable(),
    warnings: z.array(z.string()),
    duplicate: z.boolean(),
  })
  .passthrough();

export const saveListSchema = z.object({
  imports: z.array(saveImportSchema),
  count: z.number().int().nonnegative(),
});

export const saveDeleteParamsSchema = z
  .object({
    importId: importIdSchema,
  })
  .strict();

const removedCountSchema = z.number().int().nonnegative();

export const saveDeleteResultSchema = z.object({
  import_id: importIdSchema,
  deleted: z.boolean(),
  removed: z.object({
    players: removedCountSchema,
    clubs: removedCountSchema,
    nations: removedCountSchema,
    snapshots: removedCountSchema,
    field_quality_rows: removedCountSchema,
  }),
  preserved: z.array(z.string()),
});

export const datasetSummarySchema = z
  .object({
    import_id: importIdSchema,
    counts: importCountsSchema,
    quality: qualitySummarySchema,
    quality_field_registry: qualitySummarySchema,
    snapshot_quality: z.record(z.number().int().nonnegative()),
    field_quality_by_entity: z.record(z.record(z.number().int().nonnegative())),
    age: z.object({
      min: z.number().nullable(),
      avg: z.number().nullable(),
      max: z.number().nullable(),
    }),
    ability: z.object({
      ca_available: z.number().int().nonnegative(),
      pa_available: z.number().int().nonnegative(),
      ca_avg: z.number().nullable(),
      pa_avg: z.number().nullable(),
    }),
    nations: z.object({
      total: z.number().int().nonnegative(),
      named: z.number().int().nonnegative(),
      unnamed: z.number().int().nonnegative(),
    }),
    timings: importTimingsSchema,
    warnings: z.array(z.string()),
  })
  .passthrough();

export const qualityFieldsParamsSchema = z
  .object({
    importId: importIdSchema,
    status: fieldStatusSchema,
    limit: z.number().int().min(1).max(50).optional(),
    offset: z.number().int().min(0).optional(),
  })
  .strict();

export const qualityFieldsResultSchema = z
  .object({
    import_id: importIdSchema,
    scope: z.literal('registry'),
    status: fieldStatusSchema,
    total: z.number().int().nonnegative(),
    limit: z.number().int().min(1).max(50),
    offset: z.number().int().nonnegative(),
    items: z.array(
      z
        .object({
          entity_type: z.enum(['player', 'club', 'nation', 'section']),
          field_name: z.string().min(1).max(128),
          status: fieldStatusSchema,
          note: z.string().nullable(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

export const exportResultSchema = z
  .object({
    path: z.string(),
    file_name: z.string(),
    format: z.enum(['csv', 'xlsx']),
    row_count: z.number().int().nonnegative(),
    size_bytes: z.number().int().nonnegative(),
    columns: z.array(z.string()),
    include_attributes: z.boolean(),
    elapsed_ms: z.number().nonnegative(),
    import_id: importIdSchema,
  })
  .passthrough();

const integerRange = (min: number, max: number) =>
  z.number().int().min(min).max(max).optional();

export const playerFiltersSchema = z
  .object({
    importId: importIdSchema.optional(),
    query: z.string().max(100).optional(),
    ageMin: integerRange(0, 120),
    ageMax: integerRange(0, 120),
    nationIds: z.array(z.number().int().nonnegative()).max(50).optional(),
    nationName: z.string().max(100).optional(),
    clubIds: z.array(z.number().int().positive()).max(50).optional(),
    clubName: z.string().max(100).optional(),
    positions: z.array(positionCodeSchema).max(15).optional(),
    positionGroups: z.array(positionGroupSchema).max(5).optional(),
    caMin: integerRange(0, CA_PA_MAX),
    caMax: integerRange(0, CA_PA_MAX),
    paMin: integerRange(0, CA_PA_MAX),
    paMax: integerRange(0, CA_PA_MAX),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.ageMin !== undefined && value.ageMax !== undefined && value.ageMin > value.ageMax) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'ageMin cannot exceed ageMax' });
    }
    if (value.caMin !== undefined && value.caMax !== undefined && value.caMin > value.caMax) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'caMin cannot exceed caMax' });
    }
    if (value.paMin !== undefined && value.paMax !== undefined && value.paMin > value.paMax) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'paMin cannot exceed paMax' });
    }
  });

export const playerSearchParamsSchema = z
  .object({
    importId: importIdSchema.optional(),
    query: z.string().max(100).optional(),
    ageMin: integerRange(0, 120),
    ageMax: integerRange(0, 120),
    nationIds: z.array(z.number().int().nonnegative()).max(50).optional(),
    nationName: z.string().max(100).optional(),
    clubIds: z.array(z.number().int().positive()).max(50).optional(),
    clubName: z.string().max(100).optional(),
    positions: z.array(positionCodeSchema).max(15).optional(),
    positionGroups: z.array(positionGroupSchema).max(5).optional(),
    caMin: integerRange(0, CA_PA_MAX),
    caMax: integerRange(0, CA_PA_MAX),
    paMin: integerRange(0, CA_PA_MAX),
    paMax: integerRange(0, CA_PA_MAX),
    page: z.number().int().min(1).max(100_000).optional(),
    pageSize: z.number().int().min(1).max(200).optional(),
    sortBy: z
      .enum(['name', 'age', 'ca', 'pa', 'club_name', 'primary_position', 'player_uid'])
      .optional(),
    sortDir: z.enum(['asc', 'desc']).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.ageMin !== undefined && value.ageMax !== undefined && value.ageMin > value.ageMax) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'ageMin cannot exceed ageMax' });
    }
    if (value.caMin !== undefined && value.caMax !== undefined && value.caMin > value.caMax) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'caMin cannot exceed caMax' });
    }
    if (value.paMin !== undefined && value.paMax !== undefined && value.paMin > value.paMax) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'paMin cannot exceed paMax' });
    }
  });

export const playerGetParamsSchema = z
  .object({ playerUid: positiveIntSchema, importId: importIdSchema.optional() })
  .strict();

export const exportParamsSchema = z
  .object({
    importId: importIdSchema.optional(),
    query: z.string().max(100).optional(),
    ageMin: integerRange(0, 120),
    ageMax: integerRange(0, 120),
    nationIds: z.array(z.number().int().nonnegative()).max(50).optional(),
    nationName: z.string().max(100).optional(),
    clubIds: z.array(z.number().int().positive()).max(50).optional(),
    clubName: z.string().max(100).optional(),
    positions: z.array(positionCodeSchema).max(15).optional(),
    positionGroups: z.array(positionGroupSchema).max(5).optional(),
    caMin: integerRange(0, CA_PA_MAX),
    caMax: integerRange(0, CA_PA_MAX),
    paMin: integerRange(0, CA_PA_MAX),
    paMax: integerRange(0, CA_PA_MAX),
    playerUids: z.array(positiveIntSchema).max(1000).optional(),
    includeAttributes: z.boolean().optional(),
  })
  .strict();

const compact = (input: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));

export function toRpcFilters(
  params: PlayerSearchParams | ExportParams,
): Record<string, unknown> {
  return compact({
    import_id: params.importId,
    query: params.query,
    age_min: params.ageMin,
    age_max: params.ageMax,
    nation_ids: params.nationIds,
    nation_name: params.nationName,
    club_ids: params.clubIds,
    club_name: params.clubName,
    positions: params.positions,
    position_groups: params.positionGroups,
    ca_min: params.caMin,
    ca_max: params.caMax,
    pa_min: params.paMin,
    pa_max: params.paMax,
  });
}

export function toRpcSearch(params: PlayerSearchParams): Record<string, unknown> {
  return compact({
    ...toRpcFilters(params),
    page: params.page,
    page_size: params.pageSize,
    sort_by: params.sortBy,
    sort_dir: params.sortDir,
  });
}

export function toRpcExport(
  params: ExportParams,
  destination: string,
): Record<string, unknown> {
  return compact({
    ...toRpcFilters(params),
    player_uids: params.playerUids,
    include_attributes: params.includeAttributes ?? true,
    destination,
    overwrite: true,
  });
}

// ---------------------------------------------------------------------------
// player.compare / comparison presets / role scoring (Task 3B)
// ---------------------------------------------------------------------------

export const comparisonParamsSchema = z
  .object({
    playerUids: z.array(positiveIntSchema).min(2).max(6),
    importId: importIdSchema.optional(),
    weights: z.record(z.number().nonnegative()).optional(),
    roleProfile: z.string().min(1).max(64).optional(),
    includeAbility: z.boolean().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.playerUids).size !== value.playerUids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'playerUids must be unique' });
    }
    if (value.weights && value.roleProfile) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'weights and roleProfile are mutually exclusive',
      });
    }
  });

const comparisonPlayerHeadSchema = z
  .object({
    player_uid: z.number().int(),
    name: z.string().nullable(),
    age: z.number().int().nullable(),
    nation_label: z.string().nullable(),
    club_name: z.string().nullable(),
    primary_position: z.string().nullable(),
  })
  .passthrough();

const comparisonMetricRowSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    group: z.string(),
    unit: z.string(),
    values: z.record(z.number().nullable()),
    statuses: z.record(fieldStatusSchema),
    baseline_deltas: z.record(z.number().nullable()),
    min_value: z.number().nullable(),
    max_value: z.number().nullable(),
    mean: z.number().nullable(),
    ranks: z.record(z.number().int()),
    spread: z.number().nullable(),
    leader_uids: z.array(z.number().int()),
    low_uids: z.array(z.number().int()),
  })
  .passthrough();

const comparisonAbilityRowSchema = z
  .object({
    ca: numericFieldValueSchema,
    pa: numericFieldValueSchema,
    snapshot_quality: fieldStatusSchema,
  })
  .passthrough();

const weightingInfoSchema = z
  .object({
    source: z.enum(['equal', 'custom', 'role_profile']),
    profile_code: z.string().nullable(),
    weights: z.record(z.number()),
  })
  .passthrough();

const scoreContributionSchema = z
  .object({
    attribute: z.string(),
    weight: z.number(),
    value: z.number(),
    points: z.number(),
  })
  .passthrough();

const weightedScoreSchema = z
  .object({
    score_0_20: z.number().nullable(),
    score_0_100: z.number().nullable(),
    coverage: z.number(),
    contributions: z.array(scoreContributionSchema),
    missing: z.array(z.string()),
  })
  .passthrough();

export const comparisonResultSchema = z
  .object({
    players: z.array(comparisonPlayerHeadSchema),
    baseline_uid: z.number().int(),
    metrics: z.array(comparisonMetricRowSchema),
    attribute_groups: z.array(
      z.object({ id: z.string(), metrics: z.array(z.string()) }).passthrough(),
    ),
    ability: z.record(comparisonAbilityRowSchema),
    weighting: weightingInfoSchema,
    scores: z.record(weightedScoreSchema),
    position_scores: z.record(z.array(positionFitScoreSchema)).optional(),
    missing_fields: z.record(z.array(z.string())),
    unverified_fields: z.record(z.array(z.string())),
    warnings: z.array(z.string()),
    elapsed_ms: z.number().nonnegative(),
  })
  .passthrough();

const nullableWeightsSchema = z.record(z.number()).nullable();

export const presetSaveParamsSchema = z
  .object({
    presetId: z.string().min(1).max(64).optional(),
    name: z.string().min(1).max(120),
    description: z.string().max(2000).optional(),
    playerUids: z.array(positiveIntSchema).min(2).max(6),
    weights: z.record(z.number().nonnegative()).optional(),
    roleProfile: z.string().max(64).nullable().optional(),
    saveImportId: z.string().max(64).nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.playerUids).size !== value.playerUids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'playerUids must be unique' });
    }
  });

export const presetListParamsSchema = z.object({}).strict();

export const presetDeleteParamsSchema = z
  .object({ presetId: z.string().min(1).max(64) })
  .strict();

export const comparisonPresetSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    player_uids: z.array(z.number().int()),
    weights: nullableWeightsSchema,
    role_profile: z.string().nullable(),
    save_import_id: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .passthrough();

export const presetListResponseSchema = z
  .object({ presets: z.array(comparisonPresetSchema), count: z.number().int().nonnegative() })
  .passthrough();

export const presetDeleteResultSchema = z
  .object({ preset_id: z.string(), deleted: z.boolean() })
  .passthrough();

export const roleProfileSchema = z
  .object({
    code: z.string(),
    name: z.string(),
    description: z.string(),
    weights: z.record(z.number()),
    source: z.string(),
    license: z.string(),
    builtin: z.boolean(),
  })
  .passthrough();

export const roleListResponseSchema = z
  .object({ profiles: z.array(roleProfileSchema) })
  .passthrough();

export const roleScoreParamsSchema = z
  .object({
    playerUids: z.array(positiveIntSchema).min(1).max(6),
    roleCode: z.string().min(1).max(64),
    importId: importIdSchema.optional(),
    weights: z.record(z.number().nonnegative()).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.playerUids).size !== value.playerUids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'playerUids must be unique' });
    }
  });

export const roleScoreResultSchema = z
  .object({
    role: roleProfileSchema,
    scores: z.array(
      z
        .object({
          player_uid: z.number().int(),
          name: z.string().nullable(),
          role_code: z.string(),
          score_0_20: z.number().nullable(),
          score_0_100: z.number().nullable(),
          coverage: z.number(),
          contributions: z.array(scoreContributionSchema),
          missing: z.array(z.string()),
        })
        .passthrough(),
    ),
    elapsed_ms: z.number().nonnegative(),
  })
  .passthrough();

export function toRpcCompare(params: z.output<typeof comparisonParamsSchema>): Record<string, unknown> {
  return compact({
    player_uids: params.playerUids,
    import_id: params.importId,
    weights: params.weights,
    role_profile: params.roleProfile,
    include_ability: params.includeAbility,
  });
}

export function toRpcPresetSave(params: z.output<typeof presetSaveParamsSchema>): Record<string, unknown> {
  return compact({
    preset_id: params.presetId,
    name: params.name,
    description: params.description,
    player_uids: params.playerUids,
    weights: params.weights,
    role_profile: params.roleProfile ?? undefined,
    save_import_id: params.saveImportId ?? undefined,
  });
}

export function toRpcRoleScore(params: z.output<typeof roleScoreParamsSchema>): Record<string, unknown> {
  return compact({
    player_uids: params.playerUids,
    role_code: params.roleCode,
    import_id: params.importId,
    weights: params.weights,
  });
}

// ---------------------------------------------------------------------------
// tactics catalogue / My Club
// ---------------------------------------------------------------------------

const tacticsPhaseSchema = z.enum(['in_possession', 'out_of_possession']);

export const tacticsPositionSchema = z
  .object({
    code: z.string(),
    name: z.string(),
    name_zh: z.string(),
    line: z.string(),
    group: positionGroupSchema,
    slot_group: z.string().nullable(),
    slot_group_label: z.string().nullable(),
    in_formation: z.boolean(),
    description: z.string(),
  })
  .passthrough();

export const tacticsRoleSchema = z
  .object({
    key: z.string(),
    name: z.string(),
    name_zh: z.string(),
    short_zh: z.string(),
    phase: tacticsPhaseSchema,
    phase_label: z.string(),
    group: z.string(),
    group_label: z.string(),
    slots: z.array(z.string()),
    slot_labels: z.array(z.string()),
    side: z.enum(['any', 'wide']),
    requires: z.string().nullable(),
    descriptor: z.string().nullable(),
    alias: z.string().nullable(),
    tags: z.array(z.string()),
    description: z.string(),
  })
  .passthrough();

export const formationSlotSchema = z
  .object({
    id: z.string(),
    position: z.string(),
    slot_group: z.string(),
    slot_group_label: z.string(),
    side: z.enum(['left', 'center', 'right']),
    line: z.string(),
    x: z.number(),
    y: z.number(),
    default_ip_role: z.string(),
    default_oop_role: z.string(),
    allowed_ip_roles: z.array(z.string()),
    allowed_oop_roles: z.array(z.string()),
  })
  .passthrough();

export const tacticsFormationSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    subtitle: z.string(),
    family: z.enum(['fm26', 'classic']),
    family_label: z.string(),
    description: z.string(),
    shape: z.record(z.number()),
    slots: z.array(formationSlotSchema),
  })
  .passthrough();

export const tacticsCatalogSchema = z
  .object({
    positions: z.array(tacticsPositionSchema),
    slot_groups: z.array(z.object({ id: z.string(), label: z.string() }).passthrough()),
    roles: z.array(tacticsRoleSchema),
    formations: z.array(tacticsFormationSchema),
    meta: z
      .object({
        position_count: z.number().int(),
        formation_position_count: z.number().int(),
        legacy_positions: z.array(z.string()),
        ip_role_count: z.number().int(),
        oop_role_count: z.number().int(),
        role_count: z.number().int(),
        fm26_formation_count: z.number().int(),
        classic_formation_count: z.number().int(),
        formation_count: z.number().int(),
        model: z.string(),
        role_source: z.string(),
        scoring_note: z.string(),
        duties_note: z.string(),
      })
      .passthrough(),
  })
  .passthrough();

export const clubSearchParamsSchema = z
  .object({
    importId: importIdSchema.optional(),
    query: z.string().max(100).optional(),
    limit: z.number().int().min(1).max(30).optional(),
  })
  .strict();

export const clubSquadParamsSchema = z
  .object({
    importId: importIdSchema.optional(),
    clubUid: z.number().int().nonnegative().optional(),
    clubName: z.string().min(1).max(255).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.clubUid === undefined && !value.clubName?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'clubUid or clubName is required' });
    }
  });

export const clubSearchResultSchema = z
  .object({
    import_id: importIdSchema,
    query: z.string(),
    count: z.number().int().nonnegative(),
    matches: z.array(
      z
        .object({
          club_uid: z.number().int(),
          name: z.string(),
          short_name: z.string().nullable(),
          player_count: z.number().int().nonnegative(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

export const positionFitEntrySchema = z
  .object({
    code: z.string(),
    score_0_20: z.number().nullable(),
    score_0_100: z.number().nullable(),
    source: z.enum(['save_position_rating', 'editorial_position_score', 'missing']),
    status: fieldStatusSchema,
    raw_rating: z.number().int().nullable(),
    editorial_score_0_20: z.number().nullable(),
    natural: z.boolean(),
    accomplished: z.boolean(),
    missing_count: z.number().int().nonnegative(),
  })
  .passthrough();

export const roleFitEntrySchema = z
  .object({
    score_0_20: z.number().nullable(),
    score_0_100: z.number().nullable(),
    coverage: z.number(),
    status: fieldStatusSchema,
    missing_count: z.number().int().nonnegative(),
    unconfirmed_count: z.number().int().nonnegative(),
    source: z.string(),
  })
  .passthrough();

export const clubSquadResultSchema = z
  .object({
    import_id: importIdSchema,
    club: z
      .object({
        club_uid: z.number().int(),
        name: z.string(),
        short_name: z.string().nullable(),
        reputation: z.number().int().nullable(),
        last_league_position: z.number().int().nullable(),
        player_count: z.number().int().nonnegative(),
      })
      .passthrough(),
    players: z.array(
      z
        .object({
          player_uid: z.number().int(),
          name: z.string().nullable(),
          age: z.number().int().nullable(),
          nation_id: z.number().int().nullable(),
          nation_label: z.string(),
          nation_status: fieldStatusSchema,
          primary_position: z.string().nullable(),
          position_group: positionGroupSchema.nullable(),
          natural_positions: z.array(z.string()),
          accomplished_positions: z.array(z.string()),
          ca: z.number().int().nullable(),
          pa: z.number().int().nullable(),
          ability_status: fieldStatusSchema,
          quality_status: fieldStatusSchema,
          contract_end_date: z.string().nullable(),
          position_fit: z.record(positionFitEntrySchema),
          role_fit: z.record(roleFitEntrySchema),
          attributes_missing_count: z.number().int().nonnegative(),
        })
        .passthrough(),
    ),
    warnings: z.array(z.string()),
  })
  .passthrough();

export function toRpcClubSearch(params: ClubSearchParams): Record<string, unknown> {
  return compact({
    import_id: params.importId,
    query: params.query,
    limit: params.limit,
  });
}

export function toRpcClubSquad(params: ClubSquadParams): Record<string, unknown> {
  return compact({
    import_id: params.importId,
    club_uid: params.clubUid,
    club_name: params.clubName,
  });
}
