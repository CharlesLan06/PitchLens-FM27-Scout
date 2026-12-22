import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  ClubSearchParams,
  ClubSearchResult,
  ClubSquadParams,
  ClubSquadResult,
  ComparisonParams,
  ComparisonPreset,
  ComparisonResult,
  DatasetSummary,
  ExportParams,
  ExportResult,
  ImportProgress,
  IpcResult,
  PlayerDetail,
  PlayerGetParams,
  PlayerSearchParams,
  PlayerSearchResult,
  PitchLensApi,
  PresetDeleteParams,
  PresetListResponse,
  PresetSaveParams,
  QualityFieldsParams,
  QualityFieldsResult,
  RoleListResponse,
  RoleScoreParams,
  RoleScoreResult,
  SaveDeleteParams,
  SaveDeleteResult,
  SaveImport,
  SaveListResponse,
  TacticsCatalog,
} from '../shared/types';

const CHANNELS = {
  saveImport: 'save:import',
  saveList: 'save:list',
  saveSummary: 'save:summary',
  saveQualityFields: 'save:qualityFields',
  saveDelete: 'save:delete',
  playerSearch: 'player:search',
  playerGet: 'player:get',
  playerCompare: 'player:compare',
  presetSave: 'comparisonPreset:save',
  presetList: 'comparisonPreset:list',
  presetDelete: 'comparisonPreset:delete',
  roleList: 'role:list',
  roleScore: 'role:score',
  tacticsCatalog: 'tactics:catalog',
  clubSearch: 'club:search',
  clubSquad: 'club:squad',
  exportCsv: 'export:playersCsv',
  exportXlsx: 'export:playersXlsx',
  importProgress: 'save:importProgress',
} as const;

function invoke<T>(channel: string, payload: unknown): Promise<IpcResult<T>> {
  return ipcRenderer.invoke(channel, payload) as Promise<IpcResult<T>>;
}

function subscribeProgress(listener: (progress: ImportProgress) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    const candidate = value as Partial<ImportProgress>;
    if (typeof candidate.stage !== 'string' || typeof candidate.percent !== 'number') return;
    listener({
      requestId: typeof candidate.requestId === 'string' ? candidate.requestId : '',
      stage: candidate.stage,
      percent: Math.max(0, Math.min(100, candidate.percent)),
    });
  };
  ipcRenderer.on(CHANNELS.importProgress, wrapped);
  return () => {
    ipcRenderer.removeListener(CHANNELS.importProgress, wrapped);
  };
}

const api: PitchLensApi = {
  save: {
    import: () => invoke<SaveImport>(CHANNELS.saveImport, {}),
    list: (limit = 100) => invoke<SaveListResponse>(CHANNELS.saveList, { limit }),
    summary: (importId?: string) =>
      invoke<DatasetSummary>(CHANNELS.saveSummary, importId ? { importId } : {}),
    qualityFields: (params: QualityFieldsParams) =>
      invoke<QualityFieldsResult>(CHANNELS.saveQualityFields, params),
    delete: (params: SaveDeleteParams) =>
      invoke<SaveDeleteResult>(CHANNELS.saveDelete, params),
    onImportProgress: subscribeProgress,
  },
  player: {
    search: (params: PlayerSearchParams) =>
      invoke<PlayerSearchResult>(CHANNELS.playerSearch, params),
    get: (params: PlayerGetParams) => invoke<PlayerDetail>(CHANNELS.playerGet, params),
    compare: (params: ComparisonParams) =>
      invoke<ComparisonResult>(CHANNELS.playerCompare, params),
  },
  comparisonPreset: {
    save: (params: PresetSaveParams) => invoke<ComparisonPreset>(CHANNELS.presetSave, params),
    list: () => invoke<PresetListResponse>(CHANNELS.presetList, {}),
    delete: (params: PresetDeleteParams) =>
      invoke<{ preset_id: string; deleted: boolean }>(CHANNELS.presetDelete, params),
  },
  role: {
    list: () => invoke<RoleListResponse>(CHANNELS.roleList, {}),
    score: (params: RoleScoreParams) => invoke<RoleScoreResult>(CHANNELS.roleScore, params),
  },
  tactics: {
    catalog: () => invoke<TacticsCatalog>(CHANNELS.tacticsCatalog, {}),
  },
  club: {
    search: (params: ClubSearchParams) => invoke<ClubSearchResult>(CHANNELS.clubSearch, params),
    squad: (params: ClubSquadParams) => invoke<ClubSquadResult>(CHANNELS.clubSquad, params),
  },
  export: {
    playersCsv: (params: ExportParams) => invoke<ExportResult>(CHANNELS.exportCsv, params),
    playersXlsx: (params: ExportParams) => invoke<ExportResult>(CHANNELS.exportXlsx, params),
  },
};

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value as object)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

contextBridge.exposeInMainWorld('pitchlens', deepFreeze(api));
