import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DatasetSummary, SaveImport } from '@shared/types';
import { formatNumber, formatDate } from '@shared/labels';
import { api, ApiError, errorMessage, isElectron } from './lib/api';
import { ThemeProvider, useTheme } from './lib/theme';
import { clearPlayerLibraryState } from './lib/playerLibraryState';
import { APP_VERSION_LABEL } from './lib/version';
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  DatabaseIcon,
  FolderIcon,
  MonitorIcon,
  MoonIcon,
  PitchIcon,
  SettingsIcon,
  ShieldIcon,
  SunIcon,
  TrophyIcon,
  UserIcon,
} from './components/icons';
import {
  ErrorPanel,
  Notice,
  PageHeader,
  Select,
  SettingsRow,
  Spinner,
} from './components/ui';
import { SaveImportPage } from './pages/SaveImportPage';
import { PlayerDatabasePage } from './pages/PlayerDatabasePage';
import { PlayerProfilePage } from './pages/PlayerProfilePage';
import { ComparisonPage } from './pages/ComparisonPage';
import { MyClubPage } from './pages/MyClubPage';

type View =
  | { kind: 'import' }
  | { kind: 'database' }
  | { kind: 'club' }
  | { kind: 'compare' }
  | { kind: 'profile'; playerUid: number }
  | { kind: 'settings' };

// Brand mark — flat, no neon glow or gradient.
function BrandMark() {
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-nav-active-bar text-nav-mark-ink shadow-[inset_0_-2px_0_rgba(0,0,0,0.16)]">
      <span className="font-mono text-14 font-black tracking-tighter">PL</span>
    </div>
  );
}

export default function AppRoot() {
  return (
    <ThemeProvider>
      <App />
    </ThemeProvider>
  );
}

const VIEW_META: Record<View['kind'], string> = {
  import: '导入存档',
  database: '球员库',
  club: '我的俱乐部',
  compare: '球员比较',
  profile: '球员详情',
  settings: '设置',
};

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
  const mainRef = useRef<HTMLElement>(null);

  // Each page starts at its own top; without this the shared scroll container
  // keeps a deep scroll position from the previous view.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [view, activeId]);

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
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-control border border-line-subtle bg-surface-2 text-text-secondary">
            <AlertIcon size={22} />
          </div>
          <h1 className="text-18 font-semibold tracking-tight text-text-primary">请通过 Electron 启动 PitchLens</h1>
          <p className="mt-2 text-12 leading-6 text-text-secondary">
            Renderer 处于沙箱中，只能通过 preload 暴露的 IPC 白名单访问本机 Python sidecar。
            直接在浏览器打开 Vite 页面不会连接后端。
          </p>
          <code className="mt-4 inline-block rounded-control border border-line-subtle bg-surface-2 px-3 py-2 font-mono text-11 text-text-muted">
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

  const headerSubtitle =
    view.kind === 'import'
      ? '只读解析存档，建立球员快照与字段质量记录'
      : view.kind === 'database'
        ? activeImport
          ? `${activeImport.file_name} · ${formatNumber(activeImport.counts.players)} 名球员`
          : '浏览与筛选当前存档球员'
        : view.kind === 'club'
          ? activeImport
            ? `当前存档：${activeImport.file_name} · 输入俱乐部名称开始排阵`
            : '选择俱乐部，实验阵型与职责'
          : view.kind === 'profile'
          ? `球员档案 · ${activeImport?.file_name ?? ''}`
          : view.kind === 'compare'
            ? activeImport
              ? `当前存档：${activeImport.file_name}`
              : '并排比较 2–6 名球员'
            : '外观、数据与关于';

  const navItems = [
    {
      id: 'import' as const,
      label: '导入存档',
      icon: <DatabaseIcon size={18} />,
      active: view.kind === 'import',
      disabled: false,
      onClick: () => setView({ kind: 'import' }),
    },
    {
      id: 'database' as const,
      label: '球员库',
      icon: <UserIcon size={18} />,
      active: view.kind === 'database' || view.kind === 'profile',
      disabled: navDisabled,
      onClick: () => {
        if (!navDisabled) setView({ kind: 'database' });
      },
    },
    {
      id: 'club' as const,
      label: '我的俱乐部',
      icon: <PitchIcon size={18} />,
      active: view.kind === 'club',
      disabled: navDisabled,
      onClick: () => {
        if (!navDisabled) setView({ kind: 'club' });
      },
    },
    {
      id: 'compare' as const,
      label: '球员比较',
      icon: <TrophyIcon size={18} />,
      active: view.kind === 'compare',
      disabled: navDisabled,
      onClick: () => {
        if (!navDisabled) setView({ kind: 'compare' });
      },
    },
  ];

  return (
    <div className="flex h-full min-h-0 text-text-primary" data-testid="app-shell">
      <aside
        className="flex w-[240px] shrink-0 flex-col border-r border-nav-border bg-nav-bg text-nav-ink"
        data-testid="sidebar"
      >
        <div className="flex items-center gap-3 border-b border-nav-border px-5 py-[18px]">
          <BrandMark />
          <div className="min-w-0">
            <div className="text-15 font-bold tracking-tight text-nav-ink">PitchLens</div>
            <div className="mt-0.5 text-10 font-medium tracking-wide text-nav-muted">
              FM27 球探工作台
            </div>
          </div>
        </div>

        <nav className="mt-5 px-3" aria-label="主导航">
          <div className="mb-2 px-3 text-10 font-bold uppercase tracking-[0.16em] text-nav-muted">
            工作台
          </div>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              disabled={item.disabled}
              data-testid={`nav-${item.id}`}
              data-active={item.active}
              aria-current={item.active ? 'page' : undefined}
              className="nav-item mb-1"
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="mt-auto px-3 pb-2">
          <div className="mb-3 border-t border-nav-border pt-3">
            <button
              type="button"
              onClick={() => setView({ kind: 'settings' })}
              data-testid="nav-settings"
              data-active={view.kind === 'settings'}
              aria-current={view.kind === 'settings' ? 'page' : undefined}
              className="nav-item"
            >
              <SettingsIcon size={18} />
              <span>设置</span>
            </button>
          </div>

          <div className="flex items-start gap-2 rounded-control px-3 py-1.5 text-10 leading-4 text-nav-muted">
            <ShieldIcon size={14} className="mt-0.5 shrink-0" />
            <span>只读处理存档，数据不上传</span>
          </div>
        </div>

        <div className="mt-1 flex items-center justify-between border-t border-nav-border px-5 py-3 text-10 text-nav-muted">
          <span data-testid="app-version" className="font-mono">
            {APP_VERSION_LABEL}
          </span>
          <span>本地优先</span>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-line-subtle bg-[var(--color-header)] px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
              <span
                data-testid="view-title"
                className="truncate text-14 font-semibold tracking-tight text-text-primary"
              >
                {VIEW_META[view.kind]}
              </span>
            </div>
            <div className="mt-0.5 truncate pl-4 text-11 text-text-muted">{headerSubtitle}</div>
          </div>

          <div className="flex min-w-0 shrink-0 items-center gap-2.5">
            {activeImport && !activeImport.known_build ? (
              <span className="hidden items-center gap-1.5 rounded-chip border border-warning/30 bg-warning/[0.08] px-2 py-1 text-10 font-semibold text-warning xl:inline-flex">
                <AlertIcon size={11} />
                实验性 build
              </span>
            ) : null}
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-control border border-line-subtle bg-surface-1 text-text-secondary transition-colors hover:border-line-strong hover:text-text-primary"
              onClick={() => {
                const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
                setTheme(next);
              }}
              title={`切换主题：当前 ${theme === 'system' ? '跟随系统' : theme === 'light' ? '亮色' : '暗色'}`}
              aria-label="切换主题"
            >
              {theme === 'light' ? (
                <SunIcon size={16} />
              ) : theme === 'dark' ? (
                <MoonIcon size={16} />
              ) : (
                <MonitorIcon size={16} />
              )}
            </button>
            <div className="flex items-center gap-2">
              <span className="hidden text-11 text-text-muted xl:inline">当前存档</span>
              <Select
                data-testid="active-import-select"
                className="h-10 w-[210px] text-12 2xl:w-[260px]"
                aria-label="当前存档"
                value={activeId ?? ''}
                onChange={(e) => handleSelectImport(e.currentTarget.value)}
              >
                <option value="">未选择存档</option>
                {imports.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.file_name}
                    {item.known_build ? '' : ' · 实验性'}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </header>

        {bannerVisible && activeImport ? (
          <div
            className="flex shrink-0 items-start gap-3 border-b border-warning/25 bg-warning/[0.07] px-6 py-3"
            data-testid="experimental-banner"
            role="status"
          >
            <div className="mt-0.5 shrink-0 text-warning">
              <AlertIcon size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-12 font-semibold text-text-primary">
                实验性数据 · build {activeImport.build ?? '未知'}
              </div>
              <p className="mt-0.5 text-11 leading-5 text-text-secondary">
                该 build 未经 fmsave 验证，字段语义可能不准确。带「未确认」标记的字段请勿视为定论；
                切换到已验证 build 的存档后此提示会消失。
              </p>
            </div>
            <button
              type="button"
              className="rounded-control p-1 text-text-muted transition-colors hover:bg-surface-2 hover:text-text-primary"
              onClick={() => setBannerDismissedFor(activeImport.id)}
              data-testid="dismiss-experimental-banner"
              aria-label="关闭提示"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        ) : null}

        <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1480px] px-6 py-6 lg:px-7 lg:py-7">
            {loading && imports.length === 0 ? (
              <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-12 text-text-muted">
                <Spinner size={24} />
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
            ) : view.kind === 'club' && activeImport ? (
              <MyClubPage
                key={`club-${activeImport.id}`}
                importId={activeImport.id}
                importStatus={activeImport.status}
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

// ---------- Settings page ----------

type SettingsView =
  | { id: 'appearance'; label: string; description: string }
  | { id: 'data'; label: string; description: string }
  | { id: 'about'; label: string; description: string };

const SETTINGS_GROUPS: SettingsView[] = [
  {
    id: 'appearance',
    label: '外观',
    description: '亮色 / 暗色 / 跟随系统，切换立即生效。',
  },
  {
    id: 'data',
    label: '数据与存档',
    description: '本地优先，只读存档；不上传，不改原件。',
  },
  {
    id: 'about',
    label: '关于与技术详情',
    description: '版本、验证来源规则与技术说明。',
  },
];

const THEME_OPTIONS: Array<{
  value: 'light' | 'dark' | 'system';
  label: string;
  description: string;
  testId: string;
}> = [
  {
    value: 'light',
    label: '亮色',
    description: '暖白纸面，适合白天与长时间阅读。',
    testId: 'settings-theme-light',
  },
  {
    value: 'dark',
    label: '暗色',
    description: '深林炭色，适合夜间与低光环境。',
    testId: 'settings-theme-dark',
  },
  {
    value: 'system',
    label: '跟随系统',
    description: '随 Windows 外观实时切换。',
    testId: 'settings-theme-system',
  },
];

function ThemeSwatch({ kind }: { kind: 'light' | 'dark' | 'system' }) {
  const lightPane = (
    <div className="flex h-full flex-1 flex-col gap-1.5 bg-[#f2efe7] p-2.5">
      <div className="h-1.5 w-8 rounded-full bg-[#c2b8a4]" />
      <div className="h-3 w-full rounded bg-[#fffdf8] ring-1 ring-[#e1dacb]" />
      <div className="h-3 w-3/4 rounded bg-[#fffdf8] ring-1 ring-[#e1dacb]" />
    </div>
  );
  const darkPane = (
    <div className="flex h-full flex-1 flex-col gap-1.5 bg-[#0b1310] p-2.5">
      <div className="h-1.5 w-8 rounded-full bg-[#3b5246]" />
      <div className="h-3 w-full rounded bg-[#111c17] ring-1 ring-[#25372e]" />
      <div className="h-3 w-3/4 rounded bg-[#111c17] ring-1 ring-[#25372e]" />
    </div>
  );
  return (
    <div className="flex h-[78px] overflow-hidden rounded-control border border-line-subtle">
      {kind === 'light' ? lightPane : kind === 'dark' ? darkPane : (
        <>
          {lightPane}
          {darkPane}
        </>
      )}
    </div>
  );
}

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
    <div className="space-y-6">
      <PageHeader
        eyebrow="偏好设置"
        title="设置"
        description="选择界面外观，了解 PitchLens 如何保管你的存档与数据。所有偏好保存在本机，重启后继续生效。"
      />
      <div className="grid items-start gap-5 md:grid-cols-[236px_minmax(0,1fr)]">
        <nav className="card space-y-1 p-2" aria-label="设置分组">
          {SETTINGS_GROUPS.map((group) => {
            const active = activeGroup === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => setActiveGroup(group.id)}
                data-testid={`settings-group-${group.id}`}
                data-active={active}
                aria-current={active ? 'true' : undefined}
                className={`flex w-full flex-col gap-0.5 rounded-control border px-3.5 py-3 text-left transition-colors ${
                  active
                    ? 'border-accent/45 bg-accent-subtle text-accent'
                    : 'border-transparent text-text-secondary hover:bg-surface-2 hover:text-text-primary'
                }`}
              >
                <span className="text-12 font-semibold">{group.label}</span>
                <span className="text-10 leading-4 text-text-muted">{group.description}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-5">
          {activeGroup === 'appearance' && (
            <section className="card p-5 lg:p-6">
              <div className="mb-4">
                <h2 className="text-15 font-semibold text-text-primary">主题模式</h2>
                <p className="mt-1 text-12 leading-6 text-text-secondary">
                  亮色使用暖白纸面，暗色使用深林炭色；跟随系统会随 Windows 外观实时切换，
                  无需重启应用。
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="主题模式">
                {THEME_OPTIONS.map((option) => {
                  const checked = theme === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      onClick={() => setTheme(option.value)}
                      data-testid={option.testId}
                      className={`flex flex-col gap-3 rounded-panel border p-3 text-left transition-colors ${
                        checked
                          ? 'border-accent bg-accent-subtle'
                          : 'border-line-subtle bg-surface-2/50 hover:border-line-strong hover:bg-surface-2'
                      }`}
                    >
                      <ThemeSwatch kind={option.value} />
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-13 font-semibold text-text-primary">{option.label}</span>
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                              checked
                                ? 'border-accent bg-accent text-text-inverse'
                                : 'border-line-strong bg-surface-1 text-transparent'
                            }`}
                            aria-hidden="true"
                          >
                            <CheckIcon size={11} />
                          </span>
                        </div>
                        <p className="mt-1 text-11 leading-5 text-text-secondary">{option.description}</p>
                        {option.value === 'system' ? (
                          <p className="mt-1 text-11 font-medium text-accent">
                            当前系统主题：{systemTheme === 'dark' ? '暗色' : '亮色'}
                          </p>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {activeGroup === 'data' && (
            <section className="card p-5 lg:p-6">
              <div className="mb-4">
                <h2 className="text-15 font-semibold text-text-primary">数据与存档</h2>
                <p className="mt-1 text-12 leading-6 text-text-secondary">
                  PitchLens 是一台只读的本地工作台：解析结果写入本机 SQLite，不上传任何数据，
                  也不会在后台修改你的存档文件。
                </p>
              </div>
              <div className="space-y-3">
                {[
                  {
                    icon: <FolderIcon size={17} />,
                    title: '只读存档',
                    body: '导入前先复制存档副本并校验 SHA-256，原始 .fm 文件始终不被修改。',
                  },
                  {
                    icon: <MonitorIcon size={17} />,
                    title: '仅保存在本机',
                    body: '球员库、比较方案与导出文件都在本机生成，不需要账号，也不联网上传。',
                  },
                  {
                    icon: <ShieldIcon size={17} />,
                    title: '删除导入不影响原件',
                    body: '删除导入记录只会移除 PitchLens 工作台内的快照数据；原始存档与比较方案会保留。',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 rounded-panel border border-line-subtle bg-surface-2/60 p-4"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-line-subtle bg-surface-1 text-accent">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-13 font-semibold text-text-primary">{item.title}</div>
                      <div className="mt-0.5 text-12 leading-6 text-text-secondary">{item.body}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeGroup === 'about' && (
            <section className="card p-5 lg:p-6">
              <div className="mb-4">
                <h2 className="text-15 font-semibold text-text-primary">关于与技术详情</h2>
                <p className="mt-1 text-12 leading-6 text-text-secondary">
                  产品版本、验证来源规则与隐私说明。技术元数据集中在这里，主界面只保留用户需要读懂的内容。
                </p>
              </div>
              <div className="space-y-2.5">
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
