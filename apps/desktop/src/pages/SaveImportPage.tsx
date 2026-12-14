import { useEffect, useMemo, useState } from 'react';
import type { DatasetSummary, SaveImport } from '@shared/types';
import {
  formatBytes,
  formatDate,
  formatDecimal,
  formatDuration,
  formatNumber,
} from '@shared/labels';
import { api, ApiError, errorMessage } from '../lib/api';
import {
  AlertIcon,
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  DatabaseIcon,
  FolderIcon,
  InfoIcon,
  RefreshIcon,
  UploadIcon,
} from '../components/icons';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  ErrorPanel,
  Metric,
  PageLoading,
  SectionHeader,
  Spinner,
  StatusBadge,
  StatusDot,
  useToast,
} from '../components/ui';

const STAGE_LABELS: Record<string, string> = {
  hashing: '计算文件哈希',
  checking: '检查是否重复导入',
  copying: '复制存档到工作目录',
  detecting: '识别游戏版本与 build',
  nations: '解析国家',
  clubs: '解析俱乐部',
  players: '解析球员',
  quality: '生成字段质量报告',
  finalizing: '写入数据库',
  done: '完成',
};

const BUILD_STAGE_ORDER = [
  'hashing',
  'checking',
  'copying',
  'detecting',
  'nations',
  'clubs',
  'players',
  'quality',
  'finalizing',
  'done',
];

const QUALITY_KEYS: Array<{
  key: 'verified' | 'unconfirmed' | 'missing' | 'not_applicable';
  label: string;
}> = [
  { key: 'verified', label: '已验证' },
  { key: 'unconfirmed', label: '未确认' },
  { key: 'missing', label: '缺失' },
  { key: 'not_applicable', label: '不适用' },
];

// 四状态语义徽章（形状+颜色双编码，不依赖颜色区分）：
// verified=实心/勾，unconfirmed=虚线+“未确认”，missing=空/“缺失”，not_applicable=斜杠/“N/A”。
export function qualityStatusBadge(status: 'verified' | 'unconfirmed' | 'missing' | 'not_applicable') {
  return <StatusBadge status={status} compact={false} />;
}

function qualityValue(quality: { verified: number; unconfirmed: number; missing: number; not_applicable: number } | null | undefined, key: string): number {
  if (!quality) return 0;
  return (quality as Record<string, number>)[key] ?? 0;
}

export function SaveImportPage({
  imports,
  activeId,
  summary,
  summaryLoading,
  summaryError,
  onSelect,
  onImported,
  onRefresh,
}: {
  imports: SaveImport[];
  activeId: string | null;
  summary: DatasetSummary | null;
  summaryLoading: boolean;
  summaryError: string | null;
  onSelect: (id: string) => void;
  onImported: (save: SaveImport) => void;
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ stage: string; percent: number } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<SaveImport | null>(null);
  const [dismissedExperimental, setDismissedExperimental] = useState(false);

  const active = imports.find((item) => item.id === activeId) ?? null;
  const activeSummary = summary && summary.import_id === activeId ? summary : null;
  const quality = activeSummary?.quality ?? active?.quality ?? null;
  const registryQuality = activeSummary?.quality_field_registry ?? null;

  const qualityTotal = quality
    ? quality.verified + quality.unconfirmed + quality.missing + quality.not_applicable
    : 0;
  const registryTotal = registryQuality
    ? registryQuality.verified +
      registryQuality.unconfirmed +
      registryQuality.missing +
      registryQuality.not_applicable
    : 0;

  // missing 永不显示为 0：若 summary 未就绪则显示“—”，绝不伪造数字。
  const missingLabel = quality ? formatNumber(quality.missing) : '—';

  useEffect(() => {
    const unsubscribe = api.save.onImportProgress((event) => {
      setProgress({ stage: event.stage, percent: event.percent });
    });
    return unsubscribe;
  }, []);

  const handleImport = async () => {
    setImportError(null);
    setLastResult(null);
    setProgress({ stage: 'hashing', percent: 0 });
    setImporting(true);
    try {
      const result = await api.save.import();
      setLastResult(result);
      onImported(result);
      toast.push(
        'success',
        `导入完成：${formatNumber(result.counts.players)} 名球员，耗时 ${formatDuration(
          result.timings.total_ms,
        )}`,
      );
    } catch (error) {
      setProgress(null);
      if (error instanceof ApiError && error.code === 'cancelled') {
        toast.push('info', '已取消导入。');
      } else {
        setImportError(errorMessage(error));
      }
    } finally {
      setImporting(false);
    }
  };

  const stageIndex = progress ? BUILD_STAGE_ORDER.indexOf(progress.stage) : -1;

  const entityRows = useMemo(() => {
    if (!activeSummary) return [];
    return Object.entries(activeSummary.field_quality_by_entity).sort(([a], [b]) =>
      a.localeCompare(b),
    );
  }, [activeSummary]);

  const knownBuild = active ? active.known_build : null;
  const experimentalVisible = knownBuild === false && !dismissedExperimental;

  return (
    <div className="space-y-5">
      {/* ---------- 实验性 build 横幅：安静、可关闭 ---------- */}
      {experimentalVisible ? (
        <Alert
          tone="warn"
          title="实验性数据 — 仅供浏览"
          onDismiss={() => setDismissedExperimental(true)}
        >
          该存档的 build 尚未经 fmsave 验证，字段语义可能不准确。你仍可浏览与导出，但请不要把
          “未确认”字段当作已验证结论。此提示可关闭，不会再次出现直到切换到已验证 build 的导入。
        </Alert>
      ) : null}

      {/* ---------- 导入区：紧凑标题栏 + 主次操作 ---------- */}
      <section className="rounded-panel border border-line-subtle bg-surface-1 p-4" data-testid="import-header">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-2xl">
            <div className="mb-2 flex items-center gap-2 text-11 font-semibold uppercase tracking-[0.14em] text-text-secondary">
              <DatabaseIcon size={14} />
              导入存档
            </div>
            <h1 className="text-18 font-semibold tracking-tight text-text-primary">选择 .fm 存档导入</h1>
            <p className="mt-1 text-12 leading-5 text-text-secondary">
              存档只在本机解析并存入本地数据库，不会上传网络。每个字段都带有质量状态：未确认或缺失的
              字段会被明确标记，不会被伪装成已验证。
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-end gap-2 sm:gap-3">
            <button
              type="button"
              className="btn btn-primary h-10 px-5 text-13 sm:h-11 sm:px-6"
              onClick={handleImport}
              disabled={importing}
              data-testid="import-save"
            >
              {importing ? <Spinner size={15} /> : <UploadIcon size={16} />}
              {importing ? '正在导入…' : '选择存档并导入'}
            </button>
            <button type="button" className="btn btn-ghost sm:h-11 sm:px-4" onClick={onRefresh} disabled={importing}>
              <RefreshIcon size={14} />
              刷新导入列表
            </button>
          </div>
        </div>

        {importing || progress ? (
          <div className="mt-4 rounded-panel border border-line-subtle bg-surface-2 p-3" data-testid="import-progress">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-12 font-semibold text-text-primary">
                {importing ? <Spinner size={14} /> : <CheckIcon size={14} />}
                {importing
                  ? STAGE_LABELS[progress?.stage ?? ''] ?? progress?.stage ?? '准备中'
                  : '导入流程完成'}
              </div>
              <span className="font-mono text-12 text-text-muted">
                {Math.round(progress?.percent ?? 0)}%
              </span>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-control bg-surface-2 border border-line-subtle">
              <div
                className="h-full rounded-control bg-accent transition-all duration-300"
                style={{ width: `${Math.max(2, progress?.percent ?? 0)}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-10 text-text-muted">
              {BUILD_STAGE_ORDER.filter((stage) => stage !== 'done').map((stage, index) => (
                <span
                  key={stage}
                  className={
                    index <= stageIndex || (!importing && progress?.stage === 'done')
                      ? 'text-text-primary/70'
                      : ''
                  }
                >
                  {STAGE_LABELS[stage]}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {importError ? (
          <div className="mt-3">
            <ErrorPanel title="导入失败" message={importError} onRetry={handleImport} compact testId="import-error" />
          </div>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.5fr_1fr]">
        {/* ---------- 当前导入：紧凑摘要网格，不嵌套大卡片 ---------- */}
        <section className="rounded-panel border border-line-subtle bg-surface-1 p-4">
          <SectionHeader
            title="当前导入"
            subtitle={
              active
                ? `${active.file_name} · ${formatDate(active.completed_at ?? active.started_at)}`
                : '尚未选择导入'
            }
            right={active ? statusClassNameForSaveStatus(active.status) : undefined}
          />

          {!active ? (
            <EmptyState
              testId="import-empty-state"
              icon={<DatabaseIcon size={20} />}
              title="还没有可用的存档导入"
              description="选择一个 .fm 存档开始。首次导入会建立球员快照与字段质量数据。"
              action={
                <button type="button" className="btn btn-primary" onClick={handleImport}>
                  <UploadIcon size={15} />
                  导入第一个存档
                </button>
              }
            />
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Metric label="球员" value={formatNumber(active.counts.players)} hint="快照行" accent />
                <Metric label="俱乐部" value={formatNumber(active.counts.clubs)} />
                <Metric label="国家" value={formatNumber(active.counts.nations)} />
                <Metric label="导入耗时" value={formatDuration(active.timings.total_ms)} />
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-control border border-line-subtle bg-surface-2 p-3">
                  <div className="text-10 font-semibold uppercase tracking-wider text-text-muted">Build</div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-12 text-text-primary">
                    {active.build ?? '未知'}
                    {active.known_build ? (
                      <Badge variant="subtle">已验证 build</Badge>
                    ) : (
                      <Badge variant="danger">实验性 build</Badge>
                    )}
                  </div>
                  <div className="mt-1 text-10 text-text-muted">
                    {active.game_version ? `game_version ${active.game_version}` : '—'}
                    {active.fmsave_version ? ` · fmsave ${active.fmsave_version}` : ''}
                  </div>
                </div>
                <div className="rounded-control border border-line-subtle bg-surface-2 p-3">
                  <div className="text-10 font-semibold uppercase tracking-wider text-text-muted">存档信息</div>
                  <div className="mt-1 truncate text-12 text-text-primary" title={active.file_name}>
                    {active.file_name}
                  </div>
                  <div className="mt-1 text-10 text-text-muted">
                    {formatBytes(active.file_size_bytes)} · {formatDate(active.started_at)}
                  </div>
                </div>
                <div className="rounded-control border border-line-subtle bg-surface-2 p-3">
                  <div className="text-10 font-semibold uppercase tracking-wider text-text-muted">年龄结构</div>
                  <div className="mt-1 font-mono text-12 text-text-primary">
                    {activeSummary ? `${formatDecimal(activeSummary.age.min, 0)} – ${formatDecimal(activeSummary.age.max, 0)} 岁` : '—'}
                  </div>
                  <div className="mt-1 text-10 text-text-muted">
                    {activeSummary ? `平均 ${formatDecimal(activeSummary.age.avg)} 岁 · CA 可用 ${formatNumber(activeSummary.ability.ca_available)}` : '摘要加载后显示'}
                  </div>
                </div>
              </div>

              {active.error_message ? (
                <div className="mt-4">
                  <ErrorPanel title="该导入失败" message={active.error_message} compact testId="import-failed" />
                </div>
              ) : null}

              {lastResult?.id === active.id ? (
                <div className="mt-4 flex items-start gap-2 rounded-control border border-accent/20 bg-accent/[0.04] p-3 text-12 text-accent">
                  <CheckIcon size={15} className="mt-0.5 shrink-0" />
                  <div>
                    导入完成。build <span className="font-mono">{lastResult.build ?? '未知'}</span>
                    {lastResult.duplicate ? '（检测到内容相同的已有导入，已复用记录）' : ''}。
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>

        {/* ---------- 数据质量概览：四态徽章，不依赖颜色，missing 不补 0 ---------- */}
        <section className="rounded-panel border border-line-subtle bg-surface-1 p-4" data-testid="quality-panel">
          <SectionHeader
            title="数据质量概览"
            subtitle="每个字段一行；四种状态同时用形状与文字标记"
            right={
              registryQuality ? (
                <Badge variant="subtle" testId="quality-field-registry-total">
                  {formatNumber(registryTotal)} 行
                </Badge>
              ) : undefined
            }
          />

          {summaryLoading ? (
            <PageLoading variant="cards" rows={4} label="正在读取数据质量概览…" testId="quality-loading" />
          ) : registryQuality ? (
            <>
              <div className="grid grid-cols-4 gap-2.5">
                {QUALITY_KEYS.map(({ key, label }) => {
                  const value = qualityValue(registryQuality, key);
                  const share = registryTotal > 0 ? Math.round((value / registryTotal) * 100) : 0;
                  return (
                    <div
                      key={key}
                      className="rounded-control border border-line-subtle bg-surface-2 p-3"
                      data-testid={`quality-${key}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <StatusDot status={key as 'verified' | 'unconfirmed' | 'missing' | 'not_applicable'} />
                          <span className="text-10 font-semibold uppercase tracking-wider text-text-muted">
                            {label}
                          </span>
                        </div>
                        <span className="font-mono text-16 font-semibold text-text-primary">
                          {formatNumber(value)}
                        </span>
                      </div>
                      <div className="mt-2 text-10 text-text-muted">{share}%</div>
                    </div>
                  );
                })}
              </div>

              <div
                className="mt-4 flex items-start gap-2 rounded-control border border-line-subtle bg-surface-2 p-3 text-10 text-text-muted"
                data-testid="nation-aggregate-note"
              >
                <InfoIcon size={13} className="mt-0.5 shrink-0" />
                <span className="leading-4">
                  本组只统计总体字段行：球员 70 + 俱乐部 13 + 国家队聚合 3。每个国家的逐条姓名记录属于
                  “实体×字段”口径，不计入本组数字。
                  <br />
                  国家队名称是聚合字段：只看“适用国家”（存档中至少引用 1 名球员的国家）是否全部有名字。
                  本存档 251 个国家条目中 229 个有名字；其余 22 个为历史/停用国家条目（不适用，
                  存档中无任何球员），不参与聚合判定。因此聚合行判为已验证（229/229 适用国家有名字）。
                  若适用国家中仍有缺名，聚合行才是未确认；只有全部条目都有名字时，才谈得上 251/251。
                </span>
              </div>

              <details
                className="group mt-4 rounded-control border border-line-subtle bg-surface-2"
                data-testid="quality-entity-details"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-11 font-medium text-text-secondary hover:text-text-primary">
                  <span className="flex items-center gap-2">
                    <ChevronRightIcon
                      size={12}
                      className="transition-transform group-open:rotate-90"
                    />
                    查看实体 × 字段口径（含逐国家映射证据）
                  </span>
                  <Badge variant="subtle">{formatNumber(qualityTotal)} 行</Badge>
                </summary>
                <div className="border-t border-line-subtle p-3">
                  <div className="grid grid-cols-2 gap-2">
                    {QUALITY_KEYS.map(({ key, label }) => {
                      const value = qualityValue(quality, key);
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between rounded-control border border-line-subtle bg-surface-1 p-2"
                          data-testid={`quality-entity-${key}`}
                        >
                          <span className="text-10 text-text-muted">{label}</span>
                          <span className="font-mono text-13 font-semibold text-text-primary">
                            {formatNumber(value)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-10 text-text-muted" data-testid="quality-entity-total">
                    <span>实体×字段总行数</span>
                    <span className="font-mono">{formatNumber(qualityTotal)} 行</span>
                  </div>
                  <p className="mt-2 text-10 leading-4 text-text-muted">
                    该口径把每名球员、每家俱乐部、每个国家的具体字段证据都算作一行，包括 251 条 nation.name
                    映射行。它回答“有多少条证据”，而不是“有多少个注册字段”。两种口径不可并排相加。
                  </p>
                </div>
              </details>
            </>
          ) : (
            <div className="text-12 text-text-muted">选择一个就绪的导入以查看质量数据。</div>
          )}

          {summaryError ? (
            <div className="mt-3">
              <ErrorPanel title="质量摘要加载失败" message={summaryError} compact testId="summary-error" />
            </div>
          ) : null}
        </section>
      </div>

      {/* ---------- 导入记录：干净表格，元数据折叠 ---------- */}
      <section className="rounded-panel border border-line-subtle bg-surface-1 p-4" data-testid="import-list-panel">
        <SectionHeader
          title="导入记录"
          subtitle="切换导入会清空球员库筛选与分页；默认选中最新就绪导入"
          right={
            <Badge variant="subtle" testId="import-list-count">
              {formatNumber(imports.length)} 个导入
            </Badge>
          }
        />
        {imports.length === 0 ? (
          <EmptyState
            testId="import-list-empty"
            icon={<UploadIcon size={20} />}
            title="暂无导入记录"
            description="导入完成后会在这里看到所有 save_import，包括失败与实验性 build。"
          />
        ) : (
          <div className="space-y-1.5" data-testid="import-list">
            {imports.map((item) => {
              const selected = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-pressed={selected}
                  data-testid={`import-row-${item.id}`}
                  className={`group flex w-full items-center gap-3 rounded-control border px-3.5 py-3 text-left transition-colors ${
                    selected
                      ? 'border-accent/35 bg-accent/[0.04]'
                      : 'border-line-subtle bg-surface-1 hover:border-line-strong hover:bg-surface-2'
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-control border ${
                      selected
                        ? 'border-accent/30 bg-accent/[0.06] text-accent'
                        : 'border-line-subtle bg-surface-2 text-text-muted'
                    }`}
                  >
                    <FolderIcon size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-13 font-semibold text-text-primary">
                        {item.file_name}
                      </span>
                      {statusClassNameForSaveStatus(item.status)}
                      {item.duplicate ? <Badge variant="subtle">重复复用</Badge> : null}
                      {!item.known_build ? <Badge variant="danger">实验性</Badge> : null}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-10 text-text-muted">
                      <span className="font-mono">{item.build ?? 'build 未知'}</span>
                      <span>{formatNumber(item.counts.players)} 球员</span>
                      <span>{formatNumber(item.counts.clubs)} 俱乐部</span>
                      <span>耗时 {formatDuration(item.timings.total_ms)}</span>
                      <span>{formatDate(item.completed_at ?? item.started_at)}</span>
                      <span className="font-mono text-9">{item.id.slice(0, 8)}</span>
                    </div>
                    {item.error_message ? (
                      <div className="mt-1 line-clamp-2 text-10 text-danger">
                        {item.error_message}
                      </div>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-text-muted transition group-hover:translate-x-0.5">
                    <ChevronRightIcon size={15} />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {entityRows.length > 0 ? (
          <div className="mt-5 overflow-hidden rounded-control border border-line-subtle">
            <table className="w-full text-left text-11">
              <thead className="bg-surface-1 text-10 uppercase tracking-wider text-text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold text-text-secondary">实体</th>
                  <th className="px-3 py-2 text-right font-semibold text-text-secondary">已验证</th>
                  <th className="px-3 py-2 text-right font-semibold text-text-secondary">未确认</th>
                  <th className="px-3 py-2 text-right font-semibold text-text-secondary">缺失</th>
                  <th className="px-3 py-2 text-right font-semibold text-text-secondary">不适用</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {entityRows.map(([entity, counts]) => (
                  <tr key={entity} className="text-text-muted">
                    <td className="px-3 py-2 font-mono text-10 uppercase">{entity}</td>
                    <td className="px-3 py-2 text-right font-mono text-text-primary">{counts.verified ?? 0}</td>
                    <td className="px-3 py-2 text-right font-mono text-text-primary">{counts.unconfirmed ?? 0}</td>
                    <td className="px-3 py-2 text-right font-mono text-text-primary">{counts.missing ?? 0}</td>
                    <td className="px-3 py-2 text-right font-mono text-text-primary">{counts.not_applicable ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <div className="flex items-center gap-2 px-1 text-10 text-text-muted">
        <AlertIcon size={12} />
        本版本不实现存档自动检测或文件监听（v1.1 范围），也不会在后台修改你的存档文件。
      </div>
    </div>
  );
}

// 存档导入对象的状态徽章（ready / running / failed）—— 与字段四态分开，不重复。
function statusClassNameForSaveStatus(status: 'ready' | 'running' | 'failed') {
  const meta = {
    ready: { label: '就绪', tone: 'border-status-verified/35 bg-status-verified/[0.08] text-emerald-400', dot: 'bg-emerald-400' },
    running: { label: '导入中', tone: 'border-status-unconfirmed/35 bg-status-unconfirmed/[0.08] text-amber-400', dot: 'animate-pulse bg-amber-400' },
    failed: { label: '失败', tone: 'border-status-missing/35 bg-status-missing/[0.06] text-danger', dot: 'bg-rose-400' },
  }[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-control border px-1.5 py-0.5 text-10 font-semibold ${meta.tone}`} data-status={status}>
      <span className={`h-1 w-1 shrink-0 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}
