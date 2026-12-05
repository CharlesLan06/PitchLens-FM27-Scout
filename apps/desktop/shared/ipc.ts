import { z } from 'zod';
import {
  FIELD_STATUSES,
  POSITION_CODES,
  POSITION_GROUPS,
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
    caMin: integerRange(0, 100),
    caMax: integerRange(0, 100),
    paMin: integerRange(0, 100),
    paMax: integerRange(0, 100),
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
    caMin: integerRange(0, 100),
    caMax: integerRange(0, 100),
    paMin: integerRange(0, 100),
    paMax: integerRange(0, 100),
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
    caMin: integerRange(0, 100),
    caMax: integerRange(0, 100),
    paMin: integerRange(0, 100),
    paMax: integerRange(0, 100),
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
