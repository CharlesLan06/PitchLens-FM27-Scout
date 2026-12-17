import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DatasetSummary, SaveImport } from '@shared/types';
import { formatNumber, formatDate } from '@shared/labels';
import { api, ApiError, errorMessage, isElectron } from './lib/api';
import { ThemeProvider, useTheme } from './lib/theme';
import { clearPlayerLibraryState } from './lib/playerLibraryState';
import { APP_VERSION_LABEL } from './lib/version';
import {
  AlertIcon,
  ChevronRightIcon,
  CloseIcon,
  DatabaseIcon,
  FolderIcon,
  MonitorIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
  TrophyIcon,
  UserIcon,
} from './components/icons';
import {
  Button,
  ErrorPanel,
  Notice,
  SectionHeader,
  Select,
  SettingsRow,
  Spinner,
} from './components/ui';
import { SaveImportPage } from './pages/SaveImportPage';
import { PlayerDatabasePage } from './pages/PlayerDatabasePage';
import { PlayerProfilePage } from './pages/PlayerProfilePage';
import { ComparisonPage } from './pages/ComparisonPage';

type View =
  | { kind: 'import' }
  | { kind: 'database' }
  | { kind: 'compare' }
  | { kind: 'profile'; playerUid: number }
  | { kind: 'settings' };

// Brand mark — flat, no neon glow or gradient.
function BrandMark() {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-accent bg-accent text-text-inverse">
      <span className="font-mono text-15 font-black tracking-tighter">PL</span>
    </div>
  );
}

function importStatusLabel(status: SaveImport['status']): string {
  if (status === 'ready') return '就绪';
  if (status === 'running') return '导入中';
  return '失败';
}

export default function AppRoot() {
  return (
    <ThemeProvider>
      <App />
    </ThemeProvider>
  );
}

function App() {
  const { theme, setTheme, systemTheme: liveSystemTheme } = useTheme();
  const [imports, setImports] = useState<SaveImport[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [summary, setSummary] = useState<DatasetSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ kind: 'import' });
  const [bannerDismissedFor, setBannerDismissedFor] = useState<string | null>(null);

  const activeImport = useMemo(
    () => imports.find((item) => item.id === activeId) ?? null,
    [imports, activeId],
  );

  const loadImports = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.save.list(100);
      setImports(data.imports);
      setActiveId((current) => {
        if (current && data.imports.some((item) => item.id === current)) return current;
        const ready = data.imports.find((item) => item.status === 'ready');
        return ready?.id ?? data.imports[0]?.id ?? null;
      });
    } catch (cause) {
      setLoadError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadImports();
  }, [loadImports, refreshKey]);

  useEffect(() => {
    if (!activeId) {
      setSummary(null);
      setSummaryError(null);
      setSummaryLoading(false);
      return;
    }
    let cancelled = false;
    setSummary(null);
    setSummaryLoading(true);
    setSummaryError(null);
    api.save
      .summary(activeId)
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch((cause) => {
        if (!cancelled) setSummaryError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, refreshKey]);

  const handleSelectImport = (id: string) => {
    if (!id || id === activeId) return;
    // Switching imports is an explicit reset of the library view; opening a
    // profile and coming back keeps the per-import state, but a different
    // save starts its own session state (matching the existing expectations).
    if (activeId) clearPlayerLibraryState(activeId);
    setActiveId(id);
    setView((current) => (current.kind === 'profile' ? { kind: 'database' } : current));
  };

  const handleImported = (save: SaveImport) => {
    if (activeId) clearPlayerLibraryState(activeId);
    setImports((current) => [save, ...current.filter((item) => item.id !== save.id)]);
    setActiveId(save.id);
    setView({ kind: 'import' });
    setBannerDismissedFor(null);
    setRefreshKey((key) => key + 1);
  };

  /**
   * Deletes the imported snapshot only. The original FM save was never handed
   * to this code path and stays untouched. The last import is protected in the
   * UI and independently in the Python repository.
   */
  const handleDeleteImport = async (id: string) => {
    const target = imports.find((item) => item.id === id);
    if (!target) throw new ApiError('not_found', '导入记录已不存在，请刷新列表后重试。');
    if (imports.length <= 1) {
      throw new ApiError('conflict', '这是最后一个导入记录，不能删除。请先导入另一个存档。');
    }
    if (target.status === 'running') {
      throw new ApiError('conflict', '该导入仍在进行中，暂时不能删除。');
    }

    if (id === activeId) {
      const remaining = imports.filter((item) => item.id !== id);
      const replacement =
        remaining.find((item) => item.status === 'ready') ??
        remaining.find((item) => item.status !== 'running');
      if (!replacement) {
        throw new ApiError('conflict', '另一个导入仍在进行中，暂时无法切换当前导入，请稍后再试。');
      }
      // Release in-memory library/compare state before pointing the shell at
      // the replacement; the quality panel and summary follow activeId.
      if (activeId) clearPlayerLibraryState(activeId);
      setActiveId(replacement.id);
      setSummary(null);
      setSummaryError(null);
      if (view.kind !== 'import' && view.kind !== 'settings') setView({ kind: 'import' });
    }

    try {
      await api.save.delete(id);
    } catch (cause) {
      // Even a failed deletion may have raced another window; ask the backend
      // for the authoritative list rather than trusting local state.
      setRefreshKey((key) => key + 1);
      throw cause;
    }

    setImports((current) => current.filter((item) => item.id !== id));
    setRefreshKey((key) => key + 1);
  };

  const openPlayer = (playerUid: number) => setView({ kind: 'profile', playerUid });

  if (!isElectron()) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="card max-w-lg p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-control border border-line-strong bg-surface-1 text-text-secondary">
            <AlertIcon size={22} />
          </div>
          <h1 className="text-18 font-semibold tracking-tight text-text-primary">请通过 Electron 启动 PitchLens</h1>
          <p className="mt-2 text-12 leading-5 text-text-secondary">
            Renderer 处于沙箱中，只能通过 preload 暴露的 IPC 白名单访问本机 Python sidecar。
            直接在浏览器打开 Vite 页面不会连接后端。
          </p>
          <code className="mt-4 inline-block rounded-control border border-line-subtle bg-surface-1 px-3 py-2 font-mono text-11 text-text-muted">
            pnpm --dir apps/desktop dev
          </code>
        </div>
      </div>
    );
  }

  const bannerVisible =
    activeImport !== null &&
    !activeImport.known_build &&
    bannerDismissedFor !== activeImport.id;

  const navDisabled = !activeId;

  return (
    <div className="flex h-full min-h-0 text-text-primary" data-testid="app-shell">
      <aside className="flex w-[220px] shrink-0 flex-col border-r border-line-subtle bg-[var(--color-sidebar)]" data-testid="sidebar">
        <div className="flex items-center gap-3 border-b border-line-subtle px-4 py-4">
          <BrandMark />
          <div className="min-w-0">
            <div className="text-14 font-semibold tracking-tight text-text-primary">PitchLens</div>
            <div className="text-9 font-semibold uppercase tracking-[0.14em] text-text-muted">
              FM27 data workstation
            </div>
          </div>
        </div>

        <nav className="mt-3 px-2.5" aria-label="主导航">
          <div className="mb-2 px-2 text-10 font-semibold uppercase tracking-[0.14em] text-text-muted">
            工作台
          </div>
          <button
            type="button"
            onClick={() => setView({ kind: 'import' })}
            data-testid="nav-import"
            aria-current={view.kind === 'import' ? 'page' : undefined}
            className={`mb-1 flex h-9 w-full items-center gap-2.5 rounded-control border px-2.5 text-left text-12 font-semibold transition-colors ${
              view.kind === 'import'
                ? 'border-accent/35 bg-accent-subtle text-accent'
                : 'border-transparent text-text-secondary hover:bg-surface-2 hover:text-text-primary'
            }`}
          >
            <DatabaseIcon size={15} />
            导入存档
          </button>
          <button
            type="button"
            onClick={() => {
              if (!navDisabled) setView({ kind: 'database' });
            }}
            disabled={navDisabled}
            data-testid="nav-database"
            aria-current={view.kind === 'database' || view.kind === 'profile' ? 'page' : undefined}
            className={`mb-1 flex h-9 w-full items-center gap-2.5 rounded-control border px-2.5 text-left text-12 font-semibold transition-colors disabled:opacity-40 ${
              view.kind === 'database' || view.kind === 'profile'
                ? 'border-accent/35 bg-accent-subtle text-accent'
                : 'border-transparent text-text-secondary hover:bg-surface-2 hover:text-text-primary'
            }`}
          >
            <UserIcon size={15} />
            球员库
          </button>
          <button
            type="button"
            onClick={() => {
              if (!navDisabled) setView({ kind: 'compare' });
            }}
            disabled={navDisabled}
            data-testid="nav-compare"
            aria-current={view.kind === 'compare' ? 'page' : undefined}
            className={`mb-1 flex h-9 w-full items-center gap-2.5 rounded-control border px-2.5 text-left text-12 font-semibold transition-colors disabled:opacity-40 ${
              view.kind === 'compare'
                ? 'border-accent/35 bg-accent-subtle text-accent'
                : 'border-transparent text-text-secondary hover:bg-surface-2 hover:text-text-primary'
            }`}
          >
            <TrophyIcon size={15} />
            球员比较
          </button>
        </nav>

        <div className="mt-auto space-y-3 border-t border-line-subtle px-3 pb-3 pt-4">
          <button
            type="button"
            onClick={() => setView({ kind: 'settings' })}
            data-testid="nav-settings"
            aria-current={view.kind === 'settings' ? 'page' : undefined}
            className={`flex h-9 w-full items-center gap-2.5 rounded-control border px-2.5 text-left text-12 font-semibold transition-colors ${
              view.kind === 'settings'
                ? 'border-accent/35 bg-accent-subtle text-accent'
                : 'border-transparent text-text-secondary hover:bg-surface-2 hover:text-text-primary'
            }`}
          >
            <SettingsIcon size={15} />
            设置
          </button>

          <div className="rounded-panel border border-line-subtle bg-surface-1 p-3">
            <div className="flex items-center justify-between">
              <span className="text-9 font-semibold uppercase tracking-[0.12em] text-text-muted">
                当前导入
              </span>
              {activeImport ? (
                <span className={`text-10 font-semibold ${statusTone(activeImport.status)}`}>
                  {importStatusLabel(activeImport.status)}
                </span>
              ) : null}
            </div>
            {activeImport ? (
              <>
                <div className="mt-1.5 truncate text-11 font-semibold text-text-primary" title={activeImport.file_name}>
                  {activeImport.file_name}
                </div>
                <div className="mt-0.5 flex items-center gap-1 font-mono text-9 text-text-muted">
                  <FolderIcon size={10} />
                  {activeImport.build ?? 'build 未知'}
                </div>
                {!activeImport.known_build ? (
                  <div className="mt-1.5 inline-flex items-center gap-1 rounded-control border border-warning/20 bg-warning/[0.06] px-1.5 py-0.5 text-9 font-semibold text-warning">
                    <AlertIcon size={9} />
                    实验性 build
                  </div>
                ) : null}
              </>
            ) : (
              <div className="mt-1.5 text-11 text-text-muted">尚未选择导入</div>
            )}
          </div>

          <div className="rounded-panel border border-line-subtle bg-surface-1 p-3">
            <div className="flex items-center gap-1.5 text-9 font-semibold text-text-muted">
              <TrophyIcon size={13} className="text-text-muted" />
              本地优先
            </div>
            <p className="mt-1 text-9 leading-4 text-text-muted">
              存档与数据库仅保存在本机，不上传网络；原始存档始终只读。
            </p>
          </div>
        </div>
        <div
          className="px-3.5 py-2 font-mono text-9 text-text-muted"
          data-testid="app-version"
          title={`PitchLens ${APP_VERSION_LABEL}`}
        >
          {APP_VERSION_LABEL}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[56px] shrink-0 items-center justify-between gap-4 border-b border-line-subtle bg-[var(--color-header)] px-5">
          <div className="flex min-w-0 items-center gap-2 text-11">
            <span className="text-text-muted">PitchLens</span>
            <span className="text-text-muted">/</span>
            <span className="font-semibold text-text-primary" data-testid="view-title">
              {view.kind === 'import'
                ? '导入存档'
                : view.kind === 'database'
                  ? '球员库'
                  : view.kind === 'compare'
                    ? '球员比较'
                    : view.kind === 'settings'
                      ? '设置'
                      : '球员详情'}
            </span>
            {view.kind === 'profile' ? (
              <>
                <span className="text-text-muted">/</span>
                <span className="font-mono text-10 text-text-muted">#{view.playerUid}</span>
              </>
            ) : null}
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <div className="hidden shrink-0 flex-col items-end 2xl:flex">
              <span className="font-mono text-9 text-text-muted">
                {activeImport ? activeImport.build ?? 'build 未知' : ''}
              </span>
              <span className="text-9 text-text-muted">
                {activeImport ? formatDate(activeImport.completed_at ?? activeImport.started_at) : ''}
              </span>
            </div>
            <div className="flex items-end gap-2">
              <span className="font-mono text-9 text-text-muted">主题</span>
              <button
                type="button"
                className="rounded-control border border-line-control bg-surface-1 px-2 py-0.5 text-10 text-text-primary transition-colors hover:border-accent"
                onClick={() => {
                  const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
                  setTheme(next);
                }}
                title={`切换主题：当前 ${theme === 'system' ? '跟随系统' : theme === 'light' ? '亮色' : '暗色'}`}
              >
                {theme === 'light' ? <SunIcon size={13} /> : theme === 'dark' ? <MoonIcon size={13} /> : <MonitorIcon size={13} />}
              </button>
              <Select data-testid="active-import-select" value={activeId ?? ''} onChange={(e) => handleSelectImport(e.currentTarget.value)}>
                <option value="">未选择</option>
                {imports.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.file_name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </header>

        {bannerVisible && activeImport ? (
          <div
            className="flex shrink-0 items-start gap-3 border-b border-line-subtle bg-surface-0 px-4 py-3"
            data-testid="experimental-banner"
            role="status"
          >
            <div className="mt-0.5 rounded-control border border-warning/20 bg-warning/[0.06] p-1 text-warning">
              <AlertIcon size={14} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-11 font-semibold text-text-primary">实验性数据 · build {activeImport.build ?? '未知'}</div>
              <p className="mt-0.5 text-10 leading-4 text-text-secondary">
                该 build 未经 fmsave 验证，字段语义可能不准确。带“未确认”徽章的字段请勿视为已验证结论；
                切换到已知 build 的存档后此提示会消失。
              </p>
            </div>
            <button
              type="button"
              className="rounded p-0.5 text-text-muted hover:text-text-primary"
              onClick={() => setBannerDismissedFor(activeImport.id)}
              data-testid="dismiss-experimental-banner"
              aria-label="关闭提示"
            >
              <CloseIcon size={12} />
            </button>
          </div>
        ) : null}

        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1500px] px-4 py-4">
            {loading && imports.length === 0 ? (
              <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-12 text-text-muted">
                <Spinner size={22} />
                正在连接本地 Python sidecar…
              </div>
            ) : loadError ? (
              <div className="mx-auto max-w-2xl pt-10">
                <ErrorPanel
                  title="无法加载导入列表"
                  message={`${loadError}\n请确认 Python sidecar 已启动，或检查日志目录。`}
                  onRetry={() => setRefreshKey((key) => key + 1)}
                  testId="import-list-error"
                />
              </div>
            ) : view.kind === 'import' ? (
              <SaveImportPage
                imports={imports}
                activeId={activeId}
                summary={summary}
                summaryLoading={summaryLoading}
                summaryError={summaryError}
                onSelect={handleSelectImport}
                onImported={handleImported}
                onDelete={handleDeleteImport}
                onRefresh={() => setRefreshKey((key) => key + 1)}
              />
            ) : view.kind === 'database' && activeImport ? (
              <PlayerDatabasePage
                key={`db-${activeImport.id}`}
                importId={activeImport.id}
                importStatus={activeImport.status}
                onOpenPlayer={openPlayer}
              />
            ) : view.kind === 'profile' && activeImport ? (
              <PlayerProfilePage
                key={`profile-${activeImport.id}-${view.playerUid}`}
                importId={activeImport.id}
                playerUid={view.playerUid}
                onBack={() => setView({ kind: 'database' })}
              />
            ) : view.kind === 'compare' && activeImport ? (
              <ComparisonPage
                key={`compare-${activeImport.id}`}
                importId={activeImport.id}
                importStatus={activeImport.status}
                onOpenPlayer={openPlayer}
              />
            ) : view.kind === 'settings' ? (
              <SettingsPage theme={theme} setTheme={setTheme} systemTheme={liveSystemTheme} />
            ) : (
              <div className="pt-10">
                <Notice tone="info" title="尚未选择导入">
                  请先在「导入存档」页面导入一个 .fm 存档，或从上方下拉框选择一个已有导入。
                </Notice>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function statusTone(status: SaveImport['status']): string {
  if (status === 'ready') return 'text-text-primary';
  if (status === 'running') return 'text-warning';
  return 'text-text-muted';
}

// ---------- Settings page ----------

type SettingsView =
  | { id: 'appearance'; label: string; description: string }
  | { id: 'data'; label: string; description: string }
  | { id: 'about'; label: string; description: string };

const SETTINGS_GROUPS: SettingsView[] = [
  {
    id: 'appearance',
    label: '外观',
    description: '亮色 / 暗色 / 跟随系统，切换立即生效，刷新后保持。',
  },
  {
    id: 'data',
    label: '数据与存档',
    description: '本地优先，仅读取存档；不上传，不修改原存档。',
  },
  {
    id: 'about',
    label: '关于与技术详情',
    description: '产品版本、build 信息、技术栈与隐私说明。',
  },
];

function SettingsPage({
  theme,
  setTheme,
  systemTheme,
}: {
  theme: 'light' | 'dark' | 'system';
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  systemTheme: 'light' | 'dark';
}) {
  const [activeGroup, setActiveGroup] = useState<SettingsView['id']>('appearance');

  return (
    <div className="space-y-5">
      <SectionHeader title="设置" subtitle="偏好设置在这里保存，刷新后仍然生效。" />
      <div className="grid gap-4 md:grid-cols-12">
        <nav className="md:col-span-3 space-y-1">
          {SETTINGS_GROUPS.map((group) => {
            const active = activeGroup === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => setActiveGroup(group.id)}
                data-testid={`settings-group-${group.id}`}
                className={`flex w-full items-center gap-2 rounded-control border px-3 py-2.5 text-left text-11 font-semibold transition-colors ${
                  active
                    ? 'border-accent bg-accent/[0.06] text-accent'
                    : 'border-transparent text-text-secondary hover:bg-surface-2 hover:text-text-primary'
                }`}
              >
                {group.label}
              </button>
            );
          })}
        </nav>

        <div className="md:col-span-9 space-y-6">
          {activeGroup === 'appearance' && (
            <section className="rounded-panel border border-line-subtle bg-surface-1 p-4">
              <div className="mb-4">
                <div className="text-13 font-semibold text-text-primary">主题模式</div>
                <div className="mt-1 text-11 text-text-muted">
                  亮色像干净的纸张，暗色像低对比炭黑工具界面；跟随系统会随
                  Windows 系统主题实时切换。
                </div>
              </div>
              <div className="space-y-2" role="radiogroup" aria-label="主题模式">
                <SettingsRow
                  value="light"
                  label="亮色"
                  checked={theme === 'light'}
                  onChange={() => setTheme('light')}
                  testId="settings-theme-light"
                />
                <SettingsRow
                  value="dark"
                  label="暗色"
                  checked={theme === 'dark'}
                  onChange={() => setTheme('dark')}
                  testId="settings-theme-dark"
                />
                <SettingsRow
                  value="system"
                  label="跟随系统"
                  checked={theme === 'system'}
                  onChange={() => setTheme('system')}
                  testId="settings-theme-system"
                >
                  当前系统主题：{systemTheme === 'dark' ? '暗色' : '亮色'}
                </SettingsRow>
              </div>
            </section>
          )}

          {activeGroup === 'data' && (
            <section className="rounded-panel border border-line-subtle bg-surface-1 p-4">
              <div className="mb-4">
                <div className="text-13 font-semibold text-text-primary">数据与存档</div>
                <div className="mt-1 text-11 text-text-muted">
                  PitchLens 是只读的本地优先工作台：所有解析结果写入本机 SQLite，
                  不上传任何数据，也不在后台修改你的存档文件。
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex items-start gap-3 p-3 rounded-control border border-line-subtle bg-surface-2">
                  <div className="mt-0.5 shrink-0 rounded-control border border-line-control bg-surface-1 p-1 text-text-secondary">
                    <MonitorIcon size={13} />
                  </div>
                  <div className="flex-1">
                    <div className="text-12 font-semibold text-text-primary">本地优先</div>
                    <div className="mt-0.5 text-11 text-text-secondary">
                      存档与数据库仅保存在本机，不联网上传。
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3 p-3 rounded-control border border-line-subtle bg-surface-2">
                  <div className="mt-0.5 shrink-0 rounded-control border border-line-control bg-surface-1 p-1 text-text-secondary">
                    <FolderIcon size={13} />
                  </div>
                  <div className="flex-1">
                    <div className="text-12 font-semibold text-text-primary">只读存档</div>
                    <div className="mt-0.5 text-11 text-text-secondary">
                      UI 不会暗示修改原存档；切换导入不会覆盖现有数据。
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {activeGroup === 'about' && (
            <section className="rounded-panel border border-line-subtle bg-surface-1 p-4">
              <div className="mb-4">
                <div className="text-13 font-semibold text-text-primary">关于与技术详情</div>
                <div className="mt-1 text-11 text-text-muted">
                  产品版本、技术栈与隐私说明。技术元数据已降级到这里，主界面不再暴露。
                </div>
              </div>
              <div className="space-y-3">
                <SettingsRow
                  label="产品"
                  value={`PitchLens ${APP_VERSION_LABEL} · FM27 存档球探分析工作台`}
                  testId="about-product"
                />
                <SettingsRow
                  label="技术栈"
                  value="Electron + React + TypeScript + Vite + Tailwind CSS · Python 3.12 sidecar · SQLite"
                  testId="about-stack"
                />
                <SettingsRow
                  label="数据存储"
                  value="本机 SQLite；仅读取存档，不修改原存档，不上传任何数据"
                  testId="about-storage"
                />
                <SettingsRow
                  label="隔离模式"
                  value="contextIsolation + nodeIntegration + sandbox 均启用；Renderer 仅通过 preload IPC 白名单访问后端"
                  testId="about-isolation"
                />
                <SettingsRow
                  label="验证来源"
                  value="verified 字段的来源：fmsave_verified（fmsave 注册表已验证）、manual_spotcheck（人工对拍已验证）、inherited_build（继承自已验证 build）、user_override（用户指定验证，未人工对拍）。来源不新增第五态。"
                  testId="about-verification-sources"
                />
                <SettingsRow
                  label="跨 build 继承"
                  value="人工对拍或 fmsave 已验证的字段按 build 留存锚点；后续 build 字段签名（解析路径、值类型、单位、适配层版本、字段映射标识）一致才继承 verified，签名变化退回 unconfirmed 并提示“字段签名变化，需重新对拍”，缺字段为 missing，不适用为 N/A。user_override 仅对当次指定 build 生效，不参与后续继承。"
                  testId="about-verification-inheritance"
                />
                <SettingsRow
                  label="27.2.0 字段说明"
                  value="build 27.2.0+2531741 的 CA、PA、年龄、俱乐部、Unique ID、周薪、身价、合同开始日期为 user_override（用户指定验证，未人工对拍）；其余字段维持原有状态。"
                  testId="about-verification-2720"
                />
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
