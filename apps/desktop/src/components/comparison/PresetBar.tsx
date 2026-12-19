import { useCallback, useEffect, useState } from 'react';
import type { ComparisonPreset } from '@shared/types';
import { api, errorMessage } from '../../lib/api';
import { CheckIcon, CloseIcon, RefreshIcon, TrophyIcon } from '../icons';
import { Spinner, useToast } from '../ui';
import { roleDisplayName } from './roleLabels';
import { isCustomWeights, type WeightMap } from './weights';

/**
 * Save / list / load / delete comparison presets. Everything is persisted through
 * the backend (`comparisonPreset:*`); weights are stored raw so a later load can
 * rebuild exactly what the user configured.
 */
export function PresetBar({
  importId,
  playerUids,
  weights,
  roleProfile,
  onLoad,
}: {
  importId: string;
  playerUids: number[];
  weights: WeightMap;
  roleProfile: string | null;
  onLoad: (preset: ComparisonPreset) => void;
}) {
  const toast = useToast();
  const [presets, setPresets] = useState<ComparisonPreset[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.comparisonPreset.list();
      setPresets(data.presets);
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const save = useCallback(async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.push('error', '请先填写方案名称');
      return;
    }
    if (playerUids.length < 2) {
      toast.push('error', '至少选择 2 名球员才能保存方案');
      return;
    }
    setSaving(true);
    try {
      const saved = await api.comparisonPreset.save({
        name: trimmed,
        playerUids,
        weights: isCustomWeights(weights) ? weights : undefined,
        roleProfile,
        saveImportId: importId,
      });
      setPresets((current) => [saved, ...current.filter((entry) => entry.id !== saved.id)]);
      setName('');
      setError(null);
      toast.push('success', `已保存比较方案「${saved.name}」`);
    } catch (cause) {
      const message = errorMessage(cause);
      setError(message);
      toast.push('error', `保存方案失败：${message}`);
    } finally {
      setSaving(false);
    }
  }, [importId, name, playerUids, roleProfile, toast, weights]);

  const remove = useCallback(
    async (preset: ComparisonPreset) => {
      setPendingDelete(null);
      try {
        await api.comparisonPreset.delete(preset.id);
        setPresets((current) => current.filter((entry) => entry.id !== preset.id));
        toast.push('success', `已删除方案「${preset.name}」`);
      } catch (cause) {
        toast.push('error', `删除方案失败：${errorMessage(cause)}`);
      }
    },
    [toast],
  );

  return (
    <div className="card p-4" data-testid="preset-bar">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-14 font-semibold text-text-primary">比较方案</h2>
          <p className="mt-0.5 text-11 leading-5 text-text-muted">保存球员、权重与角色设置，随时重新加载</p>
        </div>
        <button
          type="button"
          className="btn btn-ghost h-7 shrink-0 px-2 text-10"
          onClick={() => void refresh()}
          disabled={loading}
          data-testid="preset-refresh"
        >
          {loading ? <Spinner size={12} /> : <RefreshIcon size={12} />}
          刷新
        </button>
      </div>

      <div className="mt-3 space-y-2">
        <input
          type="text"
          className="input h-9 w-full text-12"
          placeholder="方案名称，例如：中后卫筛选"
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
          data-testid="preset-name"
          aria-label="比较方案名称"
        />
        <button
          type="button"
          className="btn btn-primary h-9 w-full text-11"
          onClick={() => void save()}
          disabled={saving || playerUids.length < 2}
          data-testid="preset-save"
        >
          {saving ? <Spinner size={13} /> : <CheckIcon size={13} />}
          保存当前比较
        </button>
        <p className="text-10 leading-4 text-text-muted">
          将保存：已选 {playerUids.length} 人 · {isCustomWeights(weights) ? '自定义权重' : '默认权重'}
          {roleProfile ? ` · 角色 ${roleDisplayName(roleProfile, roleProfile)}` : ''}
        </p>
      </div>

      {error ? (
        <p className="mt-2 text-11 text-danger" data-testid="preset-error">
          读取方案列表失败：{error}
        </p>
      ) : null}

      <div className="mt-3.5 border-t border-line-subtle pt-3.5" data-testid="preset-list">
        {presets.length === 0 ? (
          <p className="text-11 text-text-muted" data-testid="preset-empty">
            {loading ? '正在读取方案…' : '还没有保存过比较方案。'}
          </p>
        ) : (
          <ul className="scrollbar-thin grid max-h-[228px] gap-2 overflow-y-auto pr-0.5">
            {presets.map((preset) => (
              <li
                key={preset.id}
                className="rounded-control border border-line-subtle bg-surface-2/50 px-3 py-2.5"
                data-testid={`preset-row-${preset.id}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p
                    className="min-w-0 flex-1 truncate text-12 font-semibold text-text-primary"
                    title={preset.name}
                  >
                    {preset.name}
                  </p>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      className="btn btn-secondary h-7 px-2 text-10"
                      onClick={() => onLoad(preset)}
                      data-testid={`preset-load-${preset.id}`}
                    >
                      <TrophyIcon size={11} />
                      加载
                    </button>
                    {pendingDelete === preset.id ? (
                      <>
                        <button
                          type="button"
                          className="btn h-7 border-danger/40 bg-danger/15 px-2 text-10 text-danger"
                          onClick={() => void remove(preset)}
                          data-testid={`preset-delete-confirm-${preset.id}`}
                        >
                          确认删除
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost h-7 w-7 px-0"
                          onClick={() => setPendingDelete(null)}
                          aria-label="取消删除"
                        >
                          <CloseIcon size={12} />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost h-7 px-2 text-10 text-danger hover:text-danger"
                        onClick={() => setPendingDelete(preset.id)}
                        data-testid={`preset-delete-${preset.id}`}
                      >
                        删除
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1 truncate text-10 leading-4 text-text-muted">
                  {preset.player_uids.length} 名球员 · {preset.weights ? '自定义权重' : '默认权重'}
                  {preset.role_profile ? ` · ${roleDisplayName(preset.role_profile, preset.role_profile)}` : ''} ·{' '}
                  {new Date(preset.created_at).toLocaleString('zh-CN')}
                  {preset.save_import_id && preset.save_import_id !== importId ? ' · 其他存档' : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
