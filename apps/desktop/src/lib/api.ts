import type {
  ClubSearchParams,
  ClubSquadParams,
  ComparisonParams,
  IpcResult,
  PresetSaveParams,
  RoleScoreParams,
} from '@shared/types';

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function call<T>(promise: Promise<IpcResult<T>>): Promise<T> {
  const result = await promise;
  if (!result.ok) throw new ApiError(result.error.code, result.error.message);
  return result.data;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}

export function isElectron(): boolean {
  return typeof window !== 'undefined' && typeof window.pitchlens === 'object';
}

export const api = {
  save: {
    import: () => call(window.pitchlens.save.import()),
    list: (limit = 100) => call(window.pitchlens.save.list(limit)),
    summary: (importId?: string) => call(window.pitchlens.save.summary(importId)),
    qualityFields: (params: Parameters<typeof window.pitchlens.save.qualityFields>[0]) =>
      call(window.pitchlens.save.qualityFields(params)),
    delete: (importId: string) => call(window.pitchlens.save.delete({ importId })),
    onImportProgress: (listener: Parameters<typeof window.pitchlens.save.onImportProgress>[0]) =>
      window.pitchlens.save.onImportProgress(listener),
  },
  player: {
    search: (params: Parameters<typeof window.pitchlens.player.search>[0]) =>
      call(window.pitchlens.player.search(params)),
    get: (playerUid: number, importId?: string) =>
      call(window.pitchlens.player.get({ playerUid, importId })),
    compare: (params: ComparisonParams) => call(window.pitchlens.player.compare(params)),
  },
  comparisonPreset: {
    save: (params: PresetSaveParams) => call(window.pitchlens.comparisonPreset.save(params)),
    list: () => call(window.pitchlens.comparisonPreset.list()),
    delete: (presetId: string) =>
      call(window.pitchlens.comparisonPreset.delete({ presetId })),
  },
  role: {
    list: () => call(window.pitchlens.role.list()),
    score: (params: RoleScoreParams) => call(window.pitchlens.role.score(params)),
  },
  tactics: {
    catalog: () => call(window.pitchlens.tactics.catalog()),
  },
  club: {
    search: (params: ClubSearchParams) => call(window.pitchlens.club.search(params)),
    squad: (params: ClubSquadParams) => call(window.pitchlens.club.squad(params)),
  },
  export: {
    csv: (params: Parameters<typeof window.pitchlens.export.playersCsv>[0]) =>
      call(window.pitchlens.export.playersCsv(params)),
    xlsx: (params: Parameters<typeof window.pitchlens.export.playersXlsx>[0]) =>
      call(window.pitchlens.export.playersXlsx(params)),
  },
};
