import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DatasetSummary, SaveImport } from '@shared/types';
import { formatNumber, formatDate } from '@shared/labels';
import { api, errorMessage, isElectron } from './lib/api';
import {
  AlertIcon,
  CloseIcon,
  DatabaseIcon,
  FolderIcon,
  TrophyIcon,
  UserIcon,
} from './components/icons';
import { ErrorPanel, Notice, Spinner } from './components/ui';
import { SaveImportPage } from './pages/SaveImportPage';
import { PlayerDatabasePage } from './pages/PlayerDatabasePage';
import { PlayerProfilePage } from './pages/PlayerProfilePage';
import { ComparisonPage } from './pages/ComparisonPage';

type View =
  | { kind: 'import' }
  | { kind: 'database' }
  | { kind: 'compare' }
  | { kind: 'profile'; playerUid: number };

function BrandMark() {
  return (
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-300/30 bg-gradient-to-br from-emerald-300 to-emerald-600 shadow-[0_8px_24px_rgba(61,220,151,0.25)]">
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full opacity-20" aria-hidden="true">
        <path d="M0 20h40M20 0v40" stroke="#042117" strokeWidth="1" />
        <circle cx="20" cy="20" r="8" fill="none" stroke="#042117" strokeWidth="1" />
      </svg>
      <span className="relative font-mono text-[17px] font-black tracking-tighter text-[#052117]">
        PL
      </span>
    </div>
  );
}

function statusLabel(status: SaveImport['status']): string {
  if (status === 'ready') return '就绪';
  if (status === 'running') return '导入中';
  return '失败';
}

function statusTone(status: SaveImport['status']): string {
  if (status === 'ready') return 'text-emerald-300';
  if (status === 'running') return 'text-amber-300';
  return 'text-rose-300';
}

export default function App() {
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
    setActiveId(id);
    setView((current) => (current.kind === 'profile' ? { kind: 'database' } : current));
  };

  const handleImported = (save: SaveImport) => {
    setImports((current) => [save, ...current.filter((item) => item.id !== save.id)]);
    setActiveId(save.id);
    setView({ kind: 'import' });
    setBannerDismissedFor(null);
    setRefreshKey((key) => key + 1);
  };

  const openPlayer = (playerUid: number) => setView({ kind: 'profile', playerUid });

  if (!isElectron()) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="card max-w-lg p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-400/10 text-amber-300">
            <AlertIcon size={22} />
          </div>
          <h1 className="text-[18px] font-semibold text-ink">请通过 Electron 启动 PitchLens</h1>
          <p className="mt-2 text-[12px] leading-5 text-muted">
            Renderer 处于沙箱中，只能通过 preload 暴露的 IPC 白名单访问本机 Python sidecar。
            直接在浏览器打开 Vite 页面不会连接后端。
          </p>
          <code className="mt-4 inline-block rounded-lg border border-line bg-[#080d14] px-3 py-2 font-mono text-[11px] text-emerald-300">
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

  const navDatabaseDisabled = !activeId;

  return (
    <div className="flex h-full min-h-0 text-slate-200" data-testid="app-shell">
      <aside className="flex w-[246px] shrink-0 flex-col border-r border-line bg-[#090e15]" data-testid="sidebar">
        <div className="flex items-center gap-3 px-4 py-4">
          <BrandMark />
          <div className="min-w-0">
            <div className="text-[15px] font-semibold tracking-tight text-ink">PitchLens</div>
            <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-faint">
              FM27 data workstation
            </div>
          </div>
        </div>

        <nav className="mt-2 px-2.5">
          <div className="mb-1.5 px-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-faint">
            工作台
          </div>
          <button
            type="button"
            onClick={() => setView({ kind: 'import' })}
            data-testid="nav-import"
            className={`mb-1 flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[12px] font-semibold transition ${
              view.kind === 'import'
                ? 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200'
                : 'border-transparent text-muted hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <DatabaseIcon size={16} />
            导入存档
            <span className="ml-auto font-mono text-[9px] text-faint">{imports.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!navDatabaseDisabled) setView({ kind: 'database' });
            }}
            disabled={navDatabaseDisabled}
            data-testid="nav-database"
            className={`mb-1 flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[12px] font-semibold transition disabled:opacity-40 ${
              view.kind === 'database' || view.kind === 'profile'
                ? 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200'
                : 'border-transparent text-muted hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <UserIcon size={16} />
            球员库
            <span className="ml-auto font-mono text-[9px] text-faint">
              {activeImport ? formatNumber(activeImport.counts.players) : '—'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!navDatabaseDisabled) setView({ kind: 'compare' });
            }}
            disabled={navDatabaseDisabled}
            data-testid="nav-compare"
            className={`mb-1 flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[12px] font-semibold transition disabled:opacity-40 ${
              view.kind === 'compare'
                ? 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200'
                : 'border-transparent text-muted hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <TrophyIcon size={16} />
            球员比较
            <span className="ml-auto rounded bg-emerald-400/10 px-1 py-0.5 font-mono text-[8px] text-emerald-300">
              new
            </span>
          </button>
        </nav>

        <div className="mx-3 mt-5 rounded-xl border border-line-soft bg-[#0c131d] p-3">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-faint">
              当前导入
            </span>
            {activeImport ? (
              <span className={`text-[9px] font-semibold ${statusTone(activeImport.status)}`}>
                {statusLabel(activeImport.status)}
              </span>
            ) : null}
          </div>
          {activeImport ? (
            <>
              <div
                className="mt-1.5 truncate text-[11px] font-semibold text-slate-200"
                title={activeImport.file_name}
              >
                {activeImport.file_name}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9px] text-faint">
                <FolderIcon size={10} />
                {activeImport.build ?? 'build 未知'}
              </div>
              {!activeImport.known_build ? (
                <div className="mt-1.5 inline-flex items-center gap-1 rounded border border-amber-400/20 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300">
                  <AlertIcon size={9} />
                  实验性 build
                </div>
              ) : null}
            </>
          ) : (
            <div className="mt-1.5 text-[11px] text-muted">尚未选择导入</div>
          )}
        </div>

        <div className="mt-auto space-y-3 p-3">
          <div className="rounded-xl border border-line-soft bg-[#0a1018] p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-300">
              <TrophyIcon size={13} className="text-emerald-300" />
              本地优先
            </div>
            <p className="mt-1 text-[9px] leading-4 text-faint">
              存档与数据库仅保存在本机。Renderer 启用 sandbox / contextIsolation，无 Node.js
              与文件系统访问。
            </p>
          </div>
          <div className="flex items-center justify-between px-1 text-[9px] text-faint">
            <span>v0.4.0 · Task 3B</span>
            <span className="font-mono">25 RPC</span>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[62px] shrink-0 items-center justify-between gap-4 border-b border-line bg-[#0a0f17]/90 px-5 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2 text-[11px]">
            <span className="text-faint">PitchLens</span>
            <span className="text-line">/</span>
            <span className="font-semibold text-ink" data-testid="view-title">
              {view.kind === 'import'
                ? '导入存档'
                : view.kind === 'database'
                  ? '球员库'
                  : view.kind === 'compare'
                    ? '球员比较'
                    : '球员详情'}
            </span>
            {view.kind === 'profile' ? (
              <>
                <span className="text-line">/</span>
                <span className="font-mono text-[10px] text-muted">#{view.playerUid}</span>
              </>
            ) : null}
          </div>

          <div className="flex min-w-0 items-center gap-2.5">
            <div className="hidden items-center gap-1.5 text-[9px] text-faint sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              本地 sidecar
            </div>
            <select
              className="select h-9 min-w-[190px] max-w-[360px] text-[11px]"
              value={activeId ?? ''}
              onChange={(event) => handleSelectImport(event.target.value)}
              disabled={imports.length === 0}
              aria-label="切换导入"
              data-testid="active-import-select"
            >
              {imports.length === 0 ? <option value="">暂无导入</option> : null}
              {imports.map((item) => (
                <option key={item.id} value={item.id}>
                  {statusLabel(item.status)} · {item.file_name} · {item.build ?? 'build 未知'}
                </option>
              ))}
            </select>
            {activeImport ? (
              <div className="hidden shrink-0 flex-col items-end 2xl:flex">
                <span className="font-mono text-[9px] text-muted">
                  {activeImport.build ?? 'build 未知'}
                </span>
                <span className="text-[9px] text-faint">
                  {formatDate(activeImport.completed_at ?? activeImport.started_at)}
                </span>
              </div>
            ) : null}
          </div>
        </header>

        {bannerVisible && activeImport ? (
          <div
            className="flex shrink-0 items-start gap-3 border-b border-amber-400/25 bg-gradient-to-r from-amber-500/[0.16] via-amber-400/[0.08] to-transparent px-5 py-3"
            data-testid="experimental-banner"
            role="status"
          >
            <div className="mt-0.5 rounded-lg border border-amber-400/25 bg-amber-400/10 p-1.5 text-amber-300">
              <AlertIcon size={15} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold text-amber-100">
                实验性数据 · build {activeImport.build ?? '未知'}
              </div>
              <p className="mt-0.5 text-[11px] leading-5 text-amber-100/80">
                该 build 未经 fmsave 验证，字段语义可能不准确。带“未确认”徽章的字段请勿视为已验证结论；
                切换到已知 build 的存档后此提示会消失。
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost h-8 shrink-0 border-amber-400/15 text-[10px] text-amber-100/70 hover:bg-amber-400/10 hover:text-amber-100"
              onClick={() => setBannerDismissedFor(activeImport.id)}
              data-testid="dismiss-experimental-banner"
            >
              <CloseIcon size={13} />
              关闭
            </button>
          </div>
        ) : null}

        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1500px] px-5 py-5">
            {loading && imports.length === 0 ? (
              <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-[12px] text-muted">
                <Spinner size={22} className="text-emerald-300" />
                正在连接本地 Python sidecar…
              </div>
            ) : loadError ? (
              <div className="mx-auto max-w-2xl pt-10">
                <ErrorPanel
                  title="无法加载导入列表"
                  message={`${loadError}\n请确认 Python sidecar 已启动，或检查日志目录。`}
                  onRetry={() => setRefreshKey((key) => key + 1)}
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
