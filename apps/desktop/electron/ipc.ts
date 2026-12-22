import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import path from 'node:path';
import { z, ZodError } from 'zod';
import {
  clubSearchParamsSchema,
  clubSearchResultSchema,
  clubSquadParamsSchema,
  clubSquadResultSchema,
  comparisonParamsSchema,
  comparisonPresetSchema,
  comparisonResultSchema,
  datasetSummarySchema,
  exportParamsSchema,
  exportResultSchema,
  importProgressSchema,
  playerDetailSchema,
  playerGetParamsSchema,
  playerSearchParamsSchema,
  playerSearchResultSchema,
  qualityFieldsParamsSchema,
  qualityFieldsResultSchema,
  presetDeleteParamsSchema,
  presetDeleteResultSchema,
  presetListParamsSchema,
  presetListResponseSchema,
  presetSaveParamsSchema,
  roleListResponseSchema,
  roleScoreParamsSchema,
  roleScoreResultSchema,
  saveDeleteParamsSchema,
  saveDeleteResultSchema,
  saveImportSchema,
  saveListSchema,
  tacticsCatalogSchema,
  toRpcClubSearch,
  toRpcClubSquad,
  toRpcCompare,
  toRpcExport,
  toRpcPresetSave,
  toRpcRoleScore,
  toRpcSearch,
} from '../shared/ipc';
import type {
  ClubSearchResult,
  ClubSquadResult,
  ComparisonPreset,
  ComparisonResult,
  DatasetSummary,
  ExportResult,
  IpcError,
  IpcResult,
  PlayerDetail,
  PlayerSearchResult,
  QualityFieldsResult,
  PresetListResponse,
  RoleListResponse,
  RoleScoreResult,
  SaveImport,
  SaveDeleteResult,
  SaveListResponse,
  TacticsCatalog,
} from '../shared/types';
import type { FileLogger } from './logger';
import { SidecarError, type SidecarClient, type SidecarProgress } from './sidecar';

export const IPC_CHANNELS = {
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

const LIST_TIMEOUT = 60_000;
const DELETE_TIMEOUT = 5 * 60_000;
const SEARCH_TIMEOUT = 60_000;
const DETAIL_TIMEOUT = 30_000;
const COMPARE_TIMEOUT = 60_000;
const PRESET_TIMEOUT = 20_000;
const ROLE_TIMEOUT = 60_000;
const IMPORT_TIMEOUT = 30 * 60_000;
const EXPORT_TIMEOUT = 5 * 60_000;

class RequestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RequestValidationError';
  }
}

class ResponseValidationError extends Error {
  constructor(
    message: string,
    public readonly issues: string,
  ) {
    super(message);
    this.name = 'ResponseValidationError';
  }
}

function formatIssues(error: ZodError): string {
  return error.issues
    .slice(0, 6)
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('; ');
}

function parseRequest<T>(schema: z.ZodType<T>, payload: unknown): T {
  const result = schema.safeParse(payload ?? {});
  if (!result.success) {
    throw new RequestValidationError(`参数校验失败：${formatIssues(result.error)}`);
  }
  return result.data;
}

function parseResponse<T>(schema: z.ZodType<T>, payload: unknown, method: string): T {
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new ResponseValidationError(
      `后端 ${method} 响应格式不符合契约。`,
      formatIssues(result.error),
    );
  }
  return result.data;
}

function toIpcError(error: unknown, logger: FileLogger): IpcError {
  if (error instanceof SidecarError) {
    logger.error(`sidecar error [${error.code}] ${error.message}`);
    return { code: error.code, message: error.message };
  }
  if (error instanceof RequestValidationError) {
    return { code: 'invalid_params', message: error.message };
  }
  if (error instanceof ResponseValidationError) {
    logger.error(`${error.message} ${error.issues}`);
    return { code: 'invalid_response', message: error.message };
  }
  if (error instanceof ZodError) {
    return { code: 'invalid_params', message: `参数校验失败：${formatIssues(error)}` };
  }
  const message = error instanceof Error ? error.message : String(error);
  logger.error(`unexpected ipc error: ${message}`);
  return { code: 'internal_error', message: `操作失败：${message}` };
}

function success<T>(data: T): IpcResult<T> {
  return { ok: true, data };
}

function failure<T>(error: IpcError): IpcResult<T> {
  return { ok: false, error };
}

const saveListParamsSchema = z
  .object({ limit: z.number().int().min(1).max(500).optional() })
  .strict();
const saveSummaryParamsSchema = z.object({ importId: z.string().min(1).max(64).optional() }).strict();
const emptyParamsSchema = z.object({}).strict();
const exportDialogParamsSchema = exportParamsSchema;

export interface IpcContext {
  sidecar: SidecarClient;
  logger: FileLogger;
  getWindow: () => BrowserWindow | null;
  trustedUrlPrefixes: string[];
}

export function registerIpcHandlers(context: IpcContext): void {
  const { sidecar, logger, getWindow, trustedUrlPrefixes } = context;
  let importInFlight = false;

  const assertTrusted = (event: IpcMainInvokeEvent): void => {
    const url = event.senderFrame?.url ?? '';
    if (!url || !trustedUrlPrefixes.some((prefix) => url.startsWith(prefix))) {
      throw new RequestValidationError('拒绝来自未知页面的 IPC 调用。');
    }
  };

  const notifyProgress = (progress: SidecarProgress): void => {
    const parsed = importProgressSchema.safeParse(progress);
    if (!parsed.success) return;
    const window = getWindow();
    if (window && !window.isDestroyed()) {
      window.webContents.send(IPC_CHANNELS.importProgress, parsed.data);
    }
  };

  const run = async <T>(method: string, action: () => Promise<T>): Promise<IpcResult<T>> => {
    const started = Date.now();
    try {
      const data = await action();
      logger.info(`ipc ${method} ok (${Date.now() - started}ms)`);
      return success(data);
    } catch (error) {
      const ipcError = toIpcError(error, logger);
      logger.warn(`ipc ${method} failed [${ipcError.code}] (${Date.now() - started}ms)`);
      return failure<T>(ipcError);
    }
  };

  ipcMain.handle(IPC_CHANNELS.saveList, (event, payload): Promise<IpcResult<SaveListResponse>> => {
    assertTrusted(event);
    return run('save.list', async () => {
      const params = parseRequest(saveListParamsSchema, payload);
      const data = await sidecar.request<unknown>(
        'save.list',
        { limit: params.limit ?? 100 },
        { timeoutMs: LIST_TIMEOUT },
      );
      return parseResponse(saveListSchema, data, 'save.list');
    });
  });

  ipcMain.handle(IPC_CHANNELS.saveSummary, (event, payload): Promise<IpcResult<DatasetSummary>> => {
    assertTrusted(event);
    return run('save.summary', async () => {
      const params = parseRequest(saveSummaryParamsSchema, payload);
      const data = await sidecar.request<unknown>(
        'save.summary',
        params.importId ? { import_id: params.importId } : {},
        { timeoutMs: LIST_TIMEOUT },
      );
      return parseResponse(datasetSummarySchema, data, 'save.summary');
    });
  });

  ipcMain.handle(
    IPC_CHANNELS.saveQualityFields,
    (event, payload): Promise<IpcResult<QualityFieldsResult>> => {
      assertTrusted(event);
      return run('save.quality_fields', async () => {
        const params = parseRequest(qualityFieldsParamsSchema, payload);
        const data = await sidecar.request<unknown>(
          'save.quality_fields',
          {
            import_id: params.importId,
            status: params.status,
            limit: params.limit ?? 10,
            offset: params.offset ?? 0,
          },
          { timeoutMs: LIST_TIMEOUT },
        );
        return parseResponse(qualityFieldsResultSchema, data, 'save.quality_fields');
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.saveDelete,
    (event, payload): Promise<IpcResult<SaveDeleteResult>> => {
      assertTrusted(event);
      return run('save.delete', async () => {
        const params = parseRequest(saveDeleteParamsSchema, payload);
        const data = await sidecar.request<unknown>(
          'save.delete',
          { import_id: params.importId },
          { timeoutMs: DELETE_TIMEOUT },
        );
        return parseResponse(saveDeleteResultSchema, data, 'save.delete');
      });
    },
  );

  ipcMain.handle(IPC_CHANNELS.saveImport, (event, payload): Promise<IpcResult<SaveImport>> => {
    assertTrusted(event);
    return run('save.import', async () => {
      parseRequest(emptyParamsSchema, payload);
      if (importInFlight) {
        throw new SidecarError('conflict', '已有导入正在进行，请等待当前导入完成。');
      }
      // Reserve the single import slot before awaiting the native dialog:
      // two IPC calls could otherwise open two dialogs and race into import.
      importInFlight = true;
      try {
        const window = getWindow();
        const options = {
          title: '选择 Football Manager 存档',
          properties: ['openFile'] as const,
          filters: [
            { name: 'Football Manager 存档', extensions: ['fm'] },
            { name: '所有文件', extensions: ['*'] },
          ],
        };
        const choice = window
          ? await dialog.showOpenDialog(window, { ...options, properties: [...options.properties] })
          : await dialog.showOpenDialog({ ...options, properties: [...options.properties] });
        if (choice.canceled || choice.filePaths.length === 0) {
          throw new SidecarError('cancelled', '已取消选择存档文件。');
        }
        const filePath = choice.filePaths[0];
        if (!filePath) throw new SidecarError('cancelled', '已取消选择存档文件。');

        logger.info(`import started: ${path.basename(filePath)}`);
        const data = await sidecar.request<unknown>(
          'save.import',
          { path: filePath },
          { timeoutMs: IMPORT_TIMEOUT, onProgress: notifyProgress },
        );
        return parseResponse(saveImportSchema, data, 'save.import');
      } finally {
        importInFlight = false;
      }
    });
  });

  ipcMain.handle(IPC_CHANNELS.playerSearch, (event, payload): Promise<IpcResult<PlayerSearchResult>> => {
    assertTrusted(event);
    return run('player.search', async () => {
      const params = parseRequest(playerSearchParamsSchema, payload);
      const data = await sidecar.request<unknown>('player.search', toRpcSearch(params), {
        timeoutMs: SEARCH_TIMEOUT,
      });
      return parseResponse(playerSearchResultSchema, data, 'player.search');
    });
  });

  ipcMain.handle(IPC_CHANNELS.playerGet, (event, payload): Promise<IpcResult<PlayerDetail>> => {
    assertTrusted(event);
    return run('player.get', async () => {
      const params = parseRequest(playerGetParamsSchema, payload);
      const data = await sidecar.request<unknown>(
        'player.get',
        {
          player_uid: params.playerUid,
          ...(params.importId ? { import_id: params.importId } : {}),
        },
        { timeoutMs: DETAIL_TIMEOUT },
      );
      return parseResponse(playerDetailSchema, data, 'player.get');
    });
  });

  ipcMain.handle(
    IPC_CHANNELS.playerCompare,
    (event, payload): Promise<IpcResult<ComparisonResult>> => {
      assertTrusted(event);
      return run('player.compare', async () => {
        const params = parseRequest(comparisonParamsSchema, payload);
        const data = await sidecar.request<unknown>('player.compare', toRpcCompare(params), {
          timeoutMs: COMPARE_TIMEOUT,
        });
        return parseResponse(comparisonResultSchema, data, 'player.compare');
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.presetSave,
    (event, payload): Promise<IpcResult<ComparisonPreset>> => {
      assertTrusted(event);
      return run('comparison_preset.save', async () => {
        const params = parseRequest(presetSaveParamsSchema, payload);
        const data = await sidecar.request<unknown>(
          'comparison_preset.save',
          toRpcPresetSave(params),
          { timeoutMs: PRESET_TIMEOUT },
        );
        return parseResponse(comparisonPresetSchema, data, 'comparison_preset.save');
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.presetList,
    (event, payload): Promise<IpcResult<PresetListResponse>> => {
      assertTrusted(event);
      return run('comparison_preset.list', async () => {
        parseRequest(presetListParamsSchema, payload);
        const data = await sidecar.request<unknown>('comparison_preset.list', {}, {
          timeoutMs: PRESET_TIMEOUT,
        });
        return parseResponse(presetListResponseSchema, data, 'comparison_preset.list');
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.presetDelete,
    (event, payload): Promise<IpcResult<{ preset_id: string; deleted: boolean }>> => {
      assertTrusted(event);
      return run('comparison_preset.delete', async () => {
        const params = parseRequest(presetDeleteParamsSchema, payload);
        const data = await sidecar.request<unknown>(
          'comparison_preset.delete',
          { preset_id: params.presetId },
          { timeoutMs: PRESET_TIMEOUT },
        );
        return parseResponse(presetDeleteResultSchema, data, 'comparison_preset.delete');
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.roleList,
    (event, payload): Promise<IpcResult<RoleListResponse>> => {
      assertTrusted(event);
      return run('role.list', async () => {
        parseRequest(emptyParamsSchema, payload);
        const data = await sidecar.request<unknown>('role.list', {}, {
          timeoutMs: ROLE_TIMEOUT,
        });
        return parseResponse(roleListResponseSchema, data, 'role.list');
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.roleScore,
    (event, payload): Promise<IpcResult<RoleScoreResult>> => {
      assertTrusted(event);
      return run('role.score', async () => {
        const params = parseRequest(roleScoreParamsSchema, payload);
        const data = await sidecar.request<unknown>('role.score', toRpcRoleScore(params), {
          timeoutMs: ROLE_TIMEOUT,
        });
        return parseResponse(roleScoreResultSchema, data, 'role.score');
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.tacticsCatalog,
    (event, payload): Promise<IpcResult<TacticsCatalog>> => {
      assertTrusted(event);
      return run('tactics.catalog', async () => {
        parseRequest(emptyParamsSchema, payload);
        const data = await sidecar.request<unknown>('tactics.catalog', {}, {
          timeoutMs: ROLE_TIMEOUT,
        });
        return parseResponse(tacticsCatalogSchema, data, 'tactics.catalog');
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.clubSearch,
    (event, payload): Promise<IpcResult<ClubSearchResult>> => {
      assertTrusted(event);
      return run('club.search', async () => {
        const params = parseRequest(clubSearchParamsSchema, payload);
        const data = await sidecar.request<unknown>('club.search', toRpcClubSearch(params), {
          timeoutMs: SEARCH_TIMEOUT,
        });
        return parseResponse(clubSearchResultSchema, data, 'club.search');
      });
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.clubSquad,
    (event, payload): Promise<IpcResult<ClubSquadResult>> => {
      assertTrusted(event);
      return run('club.squad', async () => {
        const params = parseRequest(clubSquadParamsSchema, payload);
        const data = await sidecar.request<unknown>('club.squad', toRpcClubSquad(params), {
          timeoutMs: SEARCH_TIMEOUT,
        });
        return parseResponse(clubSquadResultSchema, data, 'club.squad');
      });
    },
  );

  const exportHandler = (format: 'csv' | 'xlsx') =>
    async (event: IpcMainInvokeEvent, payload: unknown): Promise<IpcResult<ExportResult>> => {
      assertTrusted(event);
      return run(`export.players_${format}`, async () => {
        const params = parseRequest(exportDialogParamsSchema, payload);
        const extension = `.${format}`;
        const stamp = new Date().toISOString().slice(0, 10);
        const window = getWindow();
        const options = {
          title: `导出球员${format === 'csv' ? ' CSV' : ' XLSX'}`,
          defaultPath: path.join(
            app.getPath('documents'),
            `pitchlens-players-${stamp}${extension}`,
          ),
          filters: [
            {
              name: format === 'csv' ? 'CSV 表格' : 'Excel 工作簿',
              extensions: [format],
            },
          ],
        };
        const choice = window
          ? await dialog.showSaveDialog(window, options)
          : await dialog.showSaveDialog(options);
        if (choice.canceled || !choice.filePath) {
          throw new SidecarError('cancelled', '已取消导出。');
        }
        const destination = choice.filePath.endsWith(extension)
          ? choice.filePath
          : `${choice.filePath}${extension}`;
        const data = await sidecar.request<unknown>(
          `export.players_${format}`,
          toRpcExport(params, destination),
          { timeoutMs: EXPORT_TIMEOUT },
        );
        return parseResponse(exportResultSchema, data, `export.players_${format}`);
      });
    };

  ipcMain.handle(IPC_CHANNELS.exportCsv, exportHandler('csv'));
  ipcMain.handle(IPC_CHANNELS.exportXlsx, exportHandler('xlsx'));
}
