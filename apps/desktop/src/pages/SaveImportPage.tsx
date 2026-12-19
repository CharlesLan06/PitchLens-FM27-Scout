import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type {
  DatasetSummary,
  FieldStatus,
  ImportStatus,
  QualityFieldsResult,
  QualitySummary,
  SaveImport,
  VerificationSource,
} from '@shared/types';
import {
  formatBytes,
  formatDate,
  formatDecimal,
  formatDuration,
  formatNumber,
  VERIFICATION_SOURCE_LABELS,
  provenanceText,
} from '@shared/labels';
import { api, ApiError, errorMessage } from '../lib/api';
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DatabaseIcon,
  FolderIcon,
  InfoIcon,
  RefreshIcon,
  ShieldIcon,
  TrashIcon,
  UploadIcon,
} from '../components/icons';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  ErrorPanel,
  PageLoading,
  SectionHeader,
  Spinner,
  StatusBadge,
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

const QUALITY_KEYS: Array<{ key: FieldStatus; label: string; hint: string }> = [
  { key: 'verified', label: '已验证', hint: '有验证来源，可作为判断依据' },
  { key: 'unconfirmed', label: '未确认', hint: '值已解析，但尚未核实准确性' },
  { key: 'missing', label: '缺失', hint: '存档没有提供这一项，不按 0 处理' },
  { key: 'not_applicable', label: '不适用', hint: '该存档不发布这一项' },
];

const DETAIL_PAGE_SIZE = 8;

const VERIFICATION_SOURCES: VerificationSource[] = [
  'fmsave_verified',
  'manual_spotcheck',
  'inherited_build',
  'user_override',
];

const ENTITY_LABELS: Record<string, string> = {
  player: '球员',
  club: '俱乐部',
  nation: '国家',
  section: '区段',
};

// 四状态语义徽章（形状+颜色双编码，不依赖颜色区分）：
// verified=实心/勾，unconfirmed=虚线+“未确认”，missing=空/“缺失”，not_applicable=斜杠/“N/A”。
export function qualityStatusBadge(status: FieldStatus) {
  return <StatusBadge status={status} compact={false} />;
}

function qualityValue(quality: QualitySummary | null | undefined, key: FieldStatus): number {
  return quality ? quality[key] : 0;
}

function formatPercent(value: number, total: number): string {
  return `${total > 0 ? ((value / total) * 100).toFixed(1) : '0.0'}%`;
}

function deleteFailureMessage(error: unknown): string {
  const raw = errorMessage(error);
  if (raw.includes('cannot delete the last import')) {
    return '这是最后一个导入记录，不能删除。请先导入另一个存档。';
  }
  if (raw.includes('cannot delete an import while it is running')) {
    return '该导入仍在进行中，暂时不能删除。';
  }
  if (raw.includes('import not found')) {
    return '导入记录已不存在，请刷新列表。';
  }
  return raw;
}

export function SaveImportPage({
  imports,
  activeId,
  summary,
  summaryLoading,
  summaryError,
  onSelect,
  onImported,
  onDelete,
  onRefresh,
}: {
  imports: SaveImport[];
  activeId: string | null;
  summary: DatasetSummary | null;
  summaryLoading: boolean;
  summaryError: string | null;
  onSelect: (id: string) => void;
  onImported: (save: SaveImport) => void;
  onDelete: (id: string) => Promise<void>;
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ stage: string; percent: number | null } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<SaveImport | null>(null);
  const [dismissedExperimental, setDismissedExperimental] = useState(false);

  // Quality card -> field-detail drawer state. Only one status is open at a time.
  const [detailStatus, setDetailStatus] = useState<FieldStatus | null>(null);
  const [detailPage, setDetailPage] = useState(0);
  const [detailData, setDetailData] = useState<QualityFieldsResult | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailReloadKey, setDetailReloadKey] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<SaveImport | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const active = imports.find((item) => item.id === activeId) ?? null;
  const activeSummary = summary && summary.import_id === activeId ? summary : null;
  const quality = activeSummary?.quality ?? active?.quality ?? null;
  const registryQuality = activeSummary?.quality_field_registry ?? null;

  const registryTotal = registryQuality
    ? registryQuality.verified +
      registryQuality.unconfirmed +
      registryQuality.missing +
      registryQuality.not_applicable
    : 0;

  const detailStatusLabel = detailStatus
    ? (QUALITY_KEYS.find((item) => item.key === detailStatus)?.label ?? detailStatus)
    : '';

  useEffect(() => {
    const unsubscribe = api.save.onImportProgress((event) => {
      setProgress({ stage: event.stage, percent: event.percent });
    });
    return unsubscribe;
  }, []);

  // A different import gets a fresh quality detail state; never leave the old
  // import's field rows on screen while the new summary is loading.
  useEffect(() => {
    setDetailStatus(null);
    setDetailPage(0);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(false);
  }, [activeId]);

  useEffect(() => {
    if (!detailStatus || !activeId) {
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    setDetailData(null);
    const requestedStatus = detailStatus;
    const requestedImport = activeId;
    api.save
      .qualityFields({
        importId: requestedImport,
        status: requestedStatus,
        limit: DETAIL_PAGE_SIZE,
        offset: detailPage * DETAIL_PAGE_SIZE,
      })
      .then((data) => {
        if (cancelled) return;
        if (data.import_id !== requestedImport || data.status !== requestedStatus) return;
        setDetailData(data);
      })
      .catch((cause) => {
        if (!cancelled) setDetailError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, detailStatus, detailPage, detailReloadKey]);

  const handleImport = async () => {
    setImportError(null);
    setLastResult(null);
    setProgress({ stage: 'hashing', percent: null });
    setImporting(true);
    try {
      const result = await api.save.import();
      setProgress({ stage: 'done', percent: 100 });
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

  const deleteReplacement = deleteTarget
    ? (imports.find((item) => item.id !== deleteTarget.id && item.status === 'ready') ??
      imports.find((item) => item.id !== deleteTarget.id && item.status !== 'running') ??
      null)
    : null;
  const deleteBlocked =
    deleteTarget !== null &&
    (imports.length <= 1 ||
      deleteTarget.status === 'running' ||
      (deleteTarget.id === activeId && deleteReplacement === null));

  const openDeleteDialog = (item: SaveImport) => {
    setDeleteError(null);
    setDeleteTarget(item);
  };

  const closeDeleteDialog = () => {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting || deleteBlocked) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(deleteTarget.id);
      toast.push(
        'success',
        `已删除导入记录「${deleteTarget.file_name}」；原 FM 存档未被修改。`,
      );
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(deleteFailureMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  const reportedPercent = typeof progress?.percent === 'number' ? progress.percent : null;
  const stageIndex = progress ? BUILD_STAGE_ORDER.indexOf(progress.stage) : -1;

  const entityRows = useMemo(() => {
    if (!activeSummary) return [];
    return Object.entries(activeSummary.field_quality_by_entity).sort(([a], [b]) =>
      a.localeCompare(b),
    );
  }, [activeSummary]);

  const knownBuild = active ? active.known_build : null;
  const experimentalVisible = knownBuild === false && !dismissedExperimental;

  const toggleQualityDetail = (status: FieldStatus) => {
    if (detailStatus === status) {
      setDetailStatus(null);
      return;
    }
    setDetailStatus(status);
    setDetailPage(0);
    setDetailData(null);
    setDetailError(null);
  };

  const detailPageCount = Math.max(
    1,
    Math.ceil(
      (detailData?.total ?? (detailStatus && registryQuality ? registryQuality[detailStatus] : 0)) /
        DETAIL_PAGE_SIZE,
    ),
  );
  const displayedDetailRows = detailData?.items ?? [];
  const entityQualityTotal = quality
    ? quality.verified + quality.unconfirmed + quality.missing + quality.not_applicable
    : 0;

  const stageLabel = importing
    ? (STAGE_LABELS[progress?.stage ?? ''] ?? progress?.stage ?? '准备中')
    : '导入流程完成';

  return (
    <div className="space-y-6" data-testid="import-page">
      {/* ---------- 实验性 build 横幅：安静、可关闭 ---------- */}
      {experimentalVisible ? (
        <Alert tone="warn" title="实验性数据 — 仅供浏览" onDismiss={() => setDismissedExperimental(true)}>
          该存档的 build 尚未经 fmsave 验证，字段语义可能不准确。你仍可浏览与导出，但请不要把
          “未确认”字段当作已验证结论。此提示在本次会话内关闭后不再出现。
        </Alert>
      ) : null}

      {/* ---------- 1. 导入头部：面包屑、标题、唯一主操作 ---------- */}
      <section data-testid="import-header" aria-labelledby="import-page-title">
        <nav aria-label="面包屑" className="mb-4 flex items-center gap-1.5 text-11 text-text-muted">
          <span>本地工作台</span>
          <ChevronRightIcon size={11} />
          <span className="font-medium text-text-secondary">导入存档</span>
        </nav>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0 max-w-3xl">
            <div className="eyebrow mb-2">存档导入 · Save import</div>
            <h1
              id="import-page-title"
              className="text-24 font-bold leading-tight tracking-tight text-text-primary"
            >
              存档导入
            </h1>
            <p className="mt-2.5 text-12 leading-6 text-text-secondary">
              把 FM27 存档复制一份到本机解析，生成可筛选的球员库和字段质量记录。
              原始存档始终只读，不会被修改，也不会上传网络。
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-primary h-11 px-5 text-13"
              onClick={handleImport}
              disabled={importing}
              data-testid="import-save"
            >
              {importing ? <Spinner size={16} /> : <UploadIcon size={17} />}
              {importing ? '正在导入…' : '选择存档并导入'}
            </button>
            <button
              type="button"
              className="btn btn-ghost h-11 px-3.5"
              onClick={onRefresh}
              disabled={importing}
              data-testid="refresh-imports"
            >
              <RefreshIcon size={15} />
              刷新导入列表
            </button>
          </div>
        </div>

        {importing || progress ? (
          <div className="card mt-5 p-4" data-testid="import-progress" aria-live="polite">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5 text-13 font-semibold text-text-primary">
                {importing ? (
                  <Spinner size={16} className="text-accent" />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent-subtle text-accent">
                    <CheckIcon size={13} />
                  </span>
                )}
                <span className="truncate">{stageLabel}</span>
                {importing && stageIndex >= 0 ? (
                  <span className="shrink-0 text-11 font-normal text-text-muted">
                    第 {Math.min(stageIndex + 1, BUILD_STAGE_ORDER.length - 1)} /{' '}
                    {BUILD_STAGE_ORDER.length - 1} 步
                  </span>
                ) : null}
              </div>
              {reportedPercent !== null ? (
                <span className="shrink-0 font-mono text-13 font-semibold tabular-nums text-text-primary">
                  {formatNumber(Math.round(reportedPercent))}%
                </span>
              ) : (
                <span className="shrink-0 text-11 text-text-muted">等待实际进度…</span>
              )}
            </div>
            {reportedPercent !== null ? (
              <div className="mt-3 h-2 overflow-hidden rounded-pill border border-line-subtle bg-surface-2">
                <div
                  className="h-full rounded-pill bg-accent transition-[width] duration-150"
                  style={{ width: `${Math.max(0, Math.min(100, reportedPercent))}%` }}
                />
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-11">
              {BUILD_STAGE_ORDER.filter((stage) => stage !== 'done').map((stage, index) => {
                const reached = index < stageIndex || (!importing && progress?.stage === 'done');
                const current = index === stageIndex && importing;
                return (
                  <span
                    key={stage}
                    className={
                      current
                        ? 'font-semibold text-accent'
                        : reached
                          ? 'text-text-secondary'
                          : 'text-text-muted'
                    }
                  >
                    {STAGE_LABELS[stage]}
                  </span>
                );
              })}
            </div>
          </div>
        ) : null}

        {importError ? (
          <div className="mt-4">
            <ErrorPanel
              title="导入失败"
              message={importError}
              onRetry={handleImport}
              compact
              testId="import-error"
            />
          </div>
        ) : null}
      </section>

      {/* ---------- 2. 当前导入概览：主统计与元数据分离 ---------- */}
      <section
        className="card p-5 lg:p-6"
        data-testid="import-overview"
        aria-labelledby="import-overview-title"
      >
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="eyebrow mb-1">当前数据快照</div>
            <h2 id="import-overview-title" className="text-18 font-semibold tracking-tight text-text-primary">
              当前导入概览
            </h2>
            <p className="mt-1 truncate text-12 text-text-muted">
              {active
                ? `${active.file_name} · ${formatDate(active.completed_at ?? active.started_at)}`
                : '尚未选择导入'}
            </p>
          </div>
          {active ? <SaveStatusBadge status={active.status} /> : undefined}
        </div>

        {!active ? (
          <EmptyState
            testId="import-empty-state"
            icon={<DatabaseIcon size={22} />}
            title="还没有可用的存档导入"
            description="选择一个 .fm 存档开始。首次导入会建立球员快照与字段质量数据。"
            action={
              <button type="button" className="btn btn-primary" onClick={handleImport}>
                <UploadIcon size={16} />
                导入第一个存档
              </button>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="import-overview-stats">
              <OverviewStat
                label="球员数"
                value={formatNumber(active.counts.players)}
                hint="本次导入的球员快照"
                accent
              />
              <OverviewStat label="俱乐部数" value={formatNumber(active.counts.clubs)} hint="存档引用的俱乐部" />
              <OverviewStat label="国家数" value={formatNumber(active.counts.nations)} hint="存档中的国家条目" />
              <OverviewStat
                label="导入耗时"
                value={formatDuration(active.timings.total_ms)}
                hint="复制、解析与入库总耗时"
              />
            </div>

            <div
              className="mt-4 grid gap-px overflow-hidden rounded-panel border border-line-subtle bg-line-subtle md:grid-cols-3"
              data-testid="import-overview-meta"
            >
              <div className="min-w-0 bg-surface-1 px-4 py-4">
                <div className="text-11 font-semibold text-text-secondary">游戏 build</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-14 font-semibold tabular-nums text-text-primary">
                    {active.build ?? '未知'}
                  </span>
                  {active.known_build ? (
                    <Badge variant="accent">已验证 build</Badge>
                  ) : (
                    <Badge variant="danger">实验性 build</Badge>
                  )}
                </div>
                <div
                  className="mt-1.5 truncate text-11 text-text-muted"
                  title={`${active.game_version}${active.fmsave_version ? ` · fmsave ${active.fmsave_version}` : ''}`}
                >
                  {active.game_version ? `game_version ${active.game_version}` : 'game_version 未报告'}
                  {active.fmsave_version ? ` · fmsave ${active.fmsave_version}` : ''}
                </div>
              </div>

              <div className="min-w-0 bg-surface-1 px-4 py-4">
                <div className="text-11 font-semibold text-text-secondary">存档信息</div>
                <div className="mt-1.5 truncate text-14 font-semibold text-text-primary" title={active.file_name}>
                  {active.file_name}
                </div>
                <div
                  className="mt-1.5 truncate font-mono text-11 tabular-nums text-text-muted"
                  title={`SHA256 ${active.file_hash}`}
                >
                  {formatBytes(active.file_size_bytes)} · SHA256 {active.file_hash.slice(0, 12)}…
                </div>
              </div>

              <div className="min-w-0 bg-surface-1 px-4 py-4">
                <div className="text-11 font-semibold text-text-secondary">年龄分布</div>
                <div className="mt-1.5 font-mono text-14 font-semibold tabular-nums text-text-primary">
                  {summaryLoading
                    ? '读取中…'
                    : activeSummary
                      ? activeSummary.age.min !== null && activeSummary.age.max !== null
                        ? `${formatDecimal(activeSummary.age.min, 0)}–${formatDecimal(activeSummary.age.max, 0)} 岁`
                        : '—'
                      : '—'}
                </div>
                <div className="mt-1.5 truncate text-11 text-text-muted">
                  {summaryLoading
                    ? '摘要加载后显示平均年龄'
                    : activeSummary
                      ? `平均 ${activeSummary.age.avg !== null ? `${formatDecimal(activeSummary.age.avg)} 岁` : '—'} · CA 可用 ${formatNumber(activeSummary.ability.ca_available)}`
                      : summaryError
                        ? '摘要不可用，未显示年龄统计'
                        : '摘要尚未加载'}
                </div>
              </div>
            </div>

            {active.error_message ? (
              <div className="mt-4">
                <ErrorPanel title="该导入失败" message={active.error_message} compact testId="import-failed" />
              </div>
            ) : null}

            {lastResult?.id === active.id ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-panel border border-accent/30 bg-accent-subtle px-4 py-3 text-12 leading-5 text-text-primary">
                <CheckIcon size={16} className="mt-0.5 shrink-0 text-accent" />
                <div>
                  导入完成。build <span className="font-mono">{lastResult.build ?? '未知'}</span>
                  {lastResult.duplicate ? '（检测到内容相同的已有导入，已复用记录）' : ''}。
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* ---------- 3. 数据质量概览：四态、分段条、真实字段明细 ---------- */}
      <section
        className="card p-5 lg:p-6"
        data-testid="quality-panel"
        aria-labelledby="quality-panel-title"
      >
        <SectionHeader
          title="数据质量"
          subtitle="看清每个字段的可信程度。四种状态同时用形状、纹理与文字标记，不只靠颜色区分。"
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
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-14 font-semibold tabular-nums text-text-primary">
                  字段总数 {formatNumber(registryTotal)}
                </span>
                <span className="text-12 text-text-muted">点击任一状态卡展开该状态的字段明细</span>
              </div>
              <span className="text-11 text-text-muted">占比以字段注册表为分母</span>
            </div>

            <div className="mt-4" data-testid="quality-distribution">
              <div
                className="quality-bar"
                role="img"
                aria-label={`字段质量分布：${QUALITY_KEYS.map(
                  ({ key, label }) => `${label} ${formatNumber(qualityValue(registryQuality, key))} 行`,
                ).join('，')}`}
              >
                {QUALITY_KEYS.map(({ key, label }) => {
                  const value = qualityValue(registryQuality, key);
                  if (!value || registryTotal <= 0) return null;
                  return (
                    <div
                      key={key}
                      className="quality-bar__segment"
                      data-status={key}
                      data-testid={`quality-segment-${key}`}
                      style={{ width: `${(value / registryTotal) * 100}%` }}
                      title={`${label}：${formatNumber(value)} / ${formatNumber(registryTotal)}（${formatPercent(value, registryTotal)}）`}
                    />
                  );
                })}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-11 text-text-secondary">
                {QUALITY_KEYS.map(({ key }) => (
                  <span key={key} className="inline-flex items-center gap-1.5">
                    <StatusBadge status={key} compact />
                    <span className="font-mono tabular-nums">
                      {formatPercent(qualityValue(registryQuality, key), registryTotal)}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
              data-testid="quality-status-cards"
            >
              {QUALITY_KEYS.map(({ key, label, hint }) => {
                const value = qualityValue(registryQuality, key);
                const share = formatPercent(value, registryTotal);
                const open = detailStatus === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`group flex min-h-[154px] flex-col rounded-panel border p-4 text-left transition-all duration-150 ${
                      open
                        ? 'border-accent bg-accent-subtle shadow-[0_0_0_1px_var(--color-accent)]'
                        : 'border-line-subtle bg-surface-2/60 hover:border-line-strong hover:bg-surface-2'
                    }`}
                    data-testid={`quality-${key}`}
                    aria-expanded={open}
                    aria-controls="quality-field-details"
                    onClick={() => toggleQualityDetail(key)}
                    title={`${label}：${formatNumber(value)} 行，${share}。点击查看字段明细`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={key} />
                      <ChevronDownIcon
                        size={15}
                        className={`shrink-0 text-text-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
                      />
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="font-mono text-28 font-semibold leading-none tabular-nums text-text-primary">
                        {formatNumber(value)}
                      </span>
                      <span className="font-mono text-12 tabular-nums text-text-secondary">{share}</span>
                    </div>
                    <span className="mt-1.5 text-11 leading-4 text-text-muted">{hint}</span>
                    <span className="mt-auto flex items-center gap-1 pt-3 text-11 font-semibold text-accent">
                      {label}字段行 · {open ? '收起明细' : '查看明细'}
                      <ArrowRightIcon
                        size={12}
                        className={open ? 'rotate-90 transition-transform' : 'transition-transform group-hover:translate-x-0.5'}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            {activeSummary && Object.keys(activeSummary.verification_sources ?? {}).length > 0 ? (
              <div
                className="mt-4 rounded-panel border border-line-subtle bg-surface-2/60 px-4 py-3.5"
                data-testid="quality-source-distribution"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-12 font-semibold text-text-primary">已验证字段的来源分布</span>
                  <span className="text-11 text-text-muted">只统计已验证字段行的证据来源，不改变上方四态计数</span>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  {VERIFICATION_SOURCES.map((source) => (
                    <span
                      key={source}
                      className="flex items-center justify-between gap-2 rounded-control border border-line-subtle bg-surface-1 px-3 py-2 text-11 text-text-secondary"
                      data-testid={`quality-source-${source}`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className="text-text-muted">
                          ◇
                        </span>
                        {activeSummary.verification_source_labels?.[source] ??
                          VERIFICATION_SOURCE_LABELS[source]}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-text-primary">
                        {formatNumber(activeSummary.verification_sources?.[source] ?? 0)}
                      </span>
                    </span>
                  ))}
                </div>
                <p className="mt-2.5 text-11 leading-5 text-text-muted">
                  user_override 表示用户明确指定验证、未人工对拍，不冒充 manual_spotcheck，也不作为后续 build 的继承锚点。
                </p>
              </div>
            ) : null}

            {activeSummary && (activeSummary.signature_changed_fields?.length ?? 0) > 0 ? (
              <div
                className="mt-4 rounded-panel border border-warning/35 bg-warning/[0.07] px-4 py-3.5 text-11 leading-5 text-warning"
                data-testid="quality-signature-changed"
                role="status"
              >
                <div className="text-12 font-semibold">字段签名变化，需重新对拍</div>
                <ul className="mt-1.5 space-y-1">
                  {activeSummary.signature_changed_fields?.map((item) => (
                    <li key={item.field_key} className="font-mono text-11">
                      {item.field_key}
                      {item.note ? ` — ${item.note}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {detailStatus ? (
              <div
                id="quality-field-details"
                className="mt-4 overflow-hidden rounded-panel border border-line-strong bg-surface-1"
                data-testid="quality-field-details"
                role="region"
                aria-label={`${detailStatusLabel}字段明细`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle bg-surface-2/50 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={detailStatus} />
                    <span className="text-13 font-semibold text-text-primary">字段明细</span>
                    <span className="text-12 tabular-nums text-text-muted" data-testid="quality-details-total">
                      {detailData
                        ? `共 ${formatNumber(detailData.total)} 条`
                        : `共 ${formatNumber(registryQuality[detailStatus])} 条`}
                    </span>
                    <Badge variant="subtle">注册字段口径</Badge>
                  </div>
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-control text-text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-text-primary"
                    onClick={() => setDetailStatus(null)}
                    data-testid="quality-details-close"
                    aria-label="收起字段明细"
                    title="收起字段明细"
                  >
                    <CloseIcon size={15} />
                  </button>
                </div>

                {detailLoading ? (
                  <div
                    className="flex items-center gap-2 px-4 py-6 text-12 text-text-secondary"
                    data-testid="quality-details-loading"
                  >
                    <Spinner size={15} />
                    正在读取{detailStatusLabel}字段明细…
                  </div>
                ) : detailError ? (
                  <div className="p-4">
                    <ErrorPanel
                      title="字段明细加载失败"
                      message={detailError}
                      compact
                      testId="quality-details-error"
                      onRetry={() => setDetailReloadKey((key) => key + 1)}
                    />
                  </div>
                ) : displayedDetailRows.length === 0 ? (
                  <div
                    className="px-4 py-6 text-12 text-text-secondary"
                    data-testid="quality-details-empty"
                  >
                    当前导入没有处于“{detailStatusLabel}”状态的注册字段记录。
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] table-fixed text-left text-12">
                      <colgroup>
                        <col className="w-[88px]" />
                        <col className="w-[26%]" />
                        <col className="w-[104px]" />
                        <col />
                      </colgroup>
                      <thead className="text-11 text-text-muted">
                        <tr className="border-b border-line-subtle">
                          <th scope="col" className="px-4 py-2.5 font-semibold text-text-secondary">
                            实体
                          </th>
                          <th scope="col" className="px-4 py-2.5 font-semibold text-text-secondary">
                            字段
                          </th>
                          <th scope="col" className="px-4 py-2.5 font-semibold text-text-secondary">
                            状态
                          </th>
                          <th scope="col" className="px-4 py-2.5 font-semibold text-text-secondary">
                            口径与证据说明
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-subtle">
                        {displayedDetailRows.map((field) => (
                          <tr
                            key={`${field.entity_type}:${field.field_name}:${field.status}`}
                            className="align-top"
                            data-testid="quality-field-row"
                          >
                            <td className="px-4 py-3 text-text-secondary">
                              {ENTITY_LABELS[field.entity_type] ?? field.entity_type}
                            </td>
                            <td
                              className="break-all px-4 py-3 font-mono text-11 text-text-primary"
                              title={field.field_name}
                            >
                              {field.field_name}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={field.status} />
                            </td>
                            <td className="break-words px-4 py-3 text-12 leading-5 text-text-secondary">
                              {field.verification_source ? (
                                <div className="mb-1.5" title={provenanceText(field)}>
                                  <span
                                    className="chip"
                                    data-testid="quality-field-source"
                                    data-source={field.verification_source}
                                    title={provenanceText(field)}
                                  >
                                    <span aria-hidden="true">◇</span>
                                    {field.verification_label ??
                                      VERIFICATION_SOURCE_LABELS[field.verification_source] ??
                                      field.verification_source}
                                  </span>
                                  {field.verification_source === 'inherited_build' &&
                                  field.inherited_from_build ? (
                                    <span
                                      className="ml-1.5 text-11 text-text-muted"
                                      data-testid="quality-field-inherited"
                                    >
                                      继承自 build {field.inherited_from_build}
                                    </span>
                                  ) : null}
                                  {field.evidence_ref ? (
                                    <div
                                      className="mt-1 break-all text-11 text-text-muted"
                                      data-testid="quality-field-evidence"
                                    >
                                      证据：{field.evidence_ref}
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}
                              {field.note ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {!detailLoading && !detailError && detailData ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle bg-surface-2/40 px-4 py-2.5">
                    <span className="text-11 tabular-nums text-text-muted" data-testid="quality-details-page">
                      第 {detailPage + 1} / {detailPageCount} 页
                      {detailData.total > 0
                        ? ` · 显示 ${detailData.offset + 1}–${Math.min(detailData.offset + DETAIL_PAGE_SIZE, detailData.total)}，共 ${formatNumber(detailData.total)} 条`
                        : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="inline-flex h-8 items-center gap-1 rounded-control border border-line-strong bg-surface-1 px-2.5 text-11 font-medium text-text-secondary transition-colors duration-150 hover:border-line-strong hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-45"
                        onClick={() => setDetailPage((page) => Math.max(0, page - 1))}
                        disabled={detailPage === 0}
                        data-testid="quality-details-prev"
                        aria-label="上一页字段明细"
                      >
                        <ChevronLeftIcon size={13} />
                        上一页
                      </button>
                      <button
                        type="button"
                        className="inline-flex h-8 items-center gap-1 rounded-control border border-line-strong bg-surface-1 px-2.5 text-11 font-medium text-text-secondary transition-colors duration-150 hover:border-line-strong hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-45"
                        onClick={() => setDetailPage((page) => page + 1)}
                        disabled={detailPage + 1 >= detailPageCount}
                        data-testid="quality-details-next"
                        aria-label="下一页字段明细"
                      >
                        下一页
                        <ChevronRightIcon size={13} />
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div
              className="mt-4 flex items-start gap-2.5 rounded-panel border border-line-subtle bg-surface-2/60 px-4 py-3.5 text-11 leading-5 text-text-muted"
              data-testid="nation-aggregate-note"
            >
              <InfoIcon size={15} className="mt-0.5 shrink-0 text-info" />
              <span>
                注册字段口径（上方字段总数与状态卡）只统计数据质量注册表中的总体字段行（entity_uid = “*”）。
                实体 × 字段口径会把每名球员、每家俱乐部、每个国家的逐条字段证据都算作一行，包含逐国家名称映射行；
                两种口径回答的问题不同，不能并排相加。
              </span>
            </div>

            <details
              className="group mt-3 rounded-panel border border-line-subtle bg-surface-2/50"
              data-testid="quality-entity-details"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-12 font-semibold text-text-secondary transition-colors duration-150 hover:text-text-primary focus-visible:rounded-control [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <ChevronRightIcon
                    size={13}
                    className="transition-transform duration-150 group-open:rotate-90"
                  />
                  查看实体 × 字段口径（含逐国家映射证据）
                </span>
                <Badge variant="subtle">{formatNumber(entityQualityTotal)} 行</Badge>
              </summary>
              <div className="border-t border-line-subtle p-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {QUALITY_KEYS.map(({ key, label }) => {
                    const value = qualityValue(quality, key);
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 rounded-control border border-line-subtle bg-surface-1 px-3 py-2.5"
                        data-testid={`quality-entity-${key}`}
                      >
                        <span className="text-11 text-text-muted">{label}</span>
                        <span className="font-mono text-14 font-semibold tabular-nums text-text-primary">
                          {formatNumber(value)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div
                  className="mt-3 flex items-center justify-between text-12 text-text-secondary"
                  data-testid="quality-entity-total"
                >
                  <span>实体×字段总行数</span>
                  <span className="font-mono font-semibold tabular-nums text-text-primary">
                    {formatNumber(entityQualityTotal)} 行
                  </span>
                </div>
                <p className="mt-2 text-11 leading-5 text-text-muted">
                  它回答“有多少条具体证据”，而不是“有多少个注册字段”。两种口径不可并排相加。
                </p>
                {entityRows.length > 0 ? (
                  <div className="mt-3 overflow-x-auto rounded-control border border-line-subtle bg-surface-1">
                    <table className="w-full min-w-[520px] text-left text-12">
                      <thead className="text-11 text-text-muted">
                        <tr className="border-b border-line-subtle">
                          <th scope="col" className="px-3.5 py-2.5 font-semibold text-text-secondary">
                            实体
                          </th>
                          {QUALITY_KEYS.map(({ key, label }) => (
                            <th
                              key={key}
                              scope="col"
                              className="px-3.5 py-2.5 text-right font-semibold text-text-secondary"
                            >
                              {label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-subtle">
                        {entityRows.map(([entity, counts]) => (
                          <tr key={entity}>
                            <td className="px-3.5 py-2.5 font-mono text-11 uppercase text-text-secondary">
                              {entity}
                            </td>
                            {QUALITY_KEYS.map(({ key }) => (
                              <td
                                key={key}
                                className="px-3.5 py-2.5 text-right font-mono tabular-nums text-text-primary"
                              >
                                {formatNumber(counts[key] ?? 0)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            </details>
          </>
        ) : (
          <div className="rounded-panel border border-line-subtle bg-surface-2/60 px-4 py-5 text-12 text-text-secondary">
            选择一个就绪的导入以查看质量数据。
          </div>
        )}

        {summaryError ? (
          <div className="mt-4">
            <ErrorPanel title="质量摘要加载失败" message={summaryError} compact testId="summary-error" />
          </div>
        ) : null}
      </section>

      {/* ---------- 4. 导入记录：可选择列表，实验性与普通记录清晰区分 ---------- */}
      <section
        className="card p-5 lg:p-6"
        data-testid="import-list-panel"
        aria-labelledby="import-list-title"
      >
        <SectionHeader
          title="导入记录"
          subtitle="选择任一记录查看概览；切换导入会重置球员库的筛选与分页。"
          right={
            <Badge variant="subtle" testId="import-list-count">
              {formatNumber(imports.length)} 个导入
            </Badge>
          }
        />
        {imports.length === 0 ? (
          <EmptyState
            testId="import-list-empty"
            icon={<UploadIcon size={22} />}
            title="暂无导入记录"
            description="导入完成后会在这里看到所有 save_import，包括失败与实验性 build。"
          />
        ) : (
          <div className="space-y-2.5" data-testid="import-list" role="group" aria-label="导入记录列表">
            {imports.map((item) => {
              const selected = item.id === activeId;
              const experimental = item.is_experimental || !item.known_build;
              const rowLockReason =
                imports.length <= 1
                  ? '最后一个导入记录不可删除'
                  : item.status === 'running'
                    ? '导入进行中，暂不可删除'
                    : null;
              return (
                <div
                  key={item.id}
                  data-record-id={item.id}
                  className={`group relative flex w-full items-stretch overflow-hidden rounded-panel border transition-colors duration-150 ${
                    selected
                      ? 'border-accent/60 bg-accent-subtle'
                      : 'border-line-subtle bg-surface-1 hover:border-line-strong hover:bg-surface-2/50'
                  }`}
                >
                  {selected ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-1 bg-accent"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onSelect(item.id)}
                    aria-pressed={selected}
                    data-testid={`import-row-${item.id}`}
                    className="flex min-w-0 flex-1 items-start gap-3 rounded-panel px-4 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
                        selected
                          ? 'border-accent bg-accent text-text-inverse'
                          : 'border-line-strong bg-surface-1'
                      }`}
                    >
                      {selected ? <CheckIcon size={11} /> : null}
                    </span>
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control border ${
                        selected
                          ? 'border-accent/30 bg-surface-1 text-accent'
                          : 'border-line-subtle bg-surface-2 text-text-muted'
                      }`}
                    >
                      <FolderIcon size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-13 font-semibold text-text-primary">
                          {item.file_name}
                        </span>
                        <SaveStatusBadge status={item.status} />
                        {item.duplicate ? <Badge variant="subtle">重复复用</Badge> : null}
                        {experimental ? <Badge variant="danger">实验性</Badge> : null}
                        {selected ? <Badge variant="accent">当前选中</Badge> : null}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-11 tabular-nums text-text-secondary">
                        <span className="font-mono">{item.build ?? 'build 未知'}</span>
                        <span>{formatNumber(item.counts.players)} 球员</span>
                        <span>{formatNumber(item.counts.clubs)} 俱乐部</span>
                        <span>耗时 {formatDuration(item.timings.total_ms)}</span>
                        <span>{formatDate(item.completed_at ?? item.started_at)}</span>
                        <span
                          className="font-mono text-10 text-text-muted"
                          title={`导入 ID：${item.id}`}
                        >
                          #{item.id.slice(0, 8)}
                        </span>
                      </span>
                      {item.error_message ? (
                        <span className="mt-1.5 line-clamp-2 block text-11 text-danger">
                          {item.error_message}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1.5 shrink-0 text-text-muted transition-transform duration-150 group-hover:translate-x-0.5">
                      <ChevronRightIcon size={16} />
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center pr-2.5">
                    <button
                      type="button"
                      onClick={() => openDeleteDialog(item)}
                      disabled={rowLockReason !== null || deleting}
                      data-testid={`import-delete-${item.id}`}
                      aria-label={
                        rowLockReason
                          ? `删除导入 ${item.file_name}：${rowLockReason}`
                          : `删除导入 ${item.file_name}`
                      }
                      title={rowLockReason ?? '删除此导入记录（不删除原存档）'}
                      className="flex h-9 w-9 items-center justify-center rounded-control border border-transparent text-text-muted transition-colors duration-150 hover:border-danger/35 hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-transparent disabled:hover:bg-transparent disabled:hover:text-text-muted"
                    >
                      <TrashIcon size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="flex items-center gap-2 px-1 pb-1 text-11 leading-5 text-text-muted">
        <ShieldIcon size={14} className="shrink-0 text-accent" />
        PitchLens 只读取所选存档的副本；导入、浏览和导出均在本机完成，不会修改或上传原始存档。
      </div>

      {deleteTarget
        ? createPortal(
            <DeleteImportDialog
              target={deleteTarget}
              isActive={deleteTarget.id === activeId}
              replacement={deleteReplacement}
              blocked={deleteBlocked}
              busy={deleting}
              error={deleteError}
              onCancel={closeDeleteDialog}
              onConfirm={handleConfirmDelete}
            />,
            document.body,
          )
        : null}
    </div>
  );
}

function DeleteImportDialog({
  target,
  isActive,
  replacement,
  blocked,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  target: SaveImport;
  isActive: boolean;
  replacement: SaveImport | null;
  blocked: boolean;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      // The trigger is removed after a successful delete; guarding keeps the
      // cleanup harmless in that case.
      window.setTimeout(() => {
        if (previous?.isConnected) previous.focus();
      }, 0);
    };
  }, []);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!busy) onCancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay)] p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-import-title"
        aria-describedby="delete-import-description"
        data-testid="delete-import-dialog"
        onKeyDown={handleKeyDown}
        className="fade-in w-full max-w-[540px] rounded-panel border border-line-strong bg-surface-1 p-6 shadow-pop"
      >
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-danger/35 bg-danger/10 text-danger"
          >
            <TrashIcon size={18} />
          </span>
          <div className="min-w-0">
            <h2 id="delete-import-title" className="text-18 font-semibold tracking-tight text-text-primary">
              删除导入记录？
            </h2>
            <p id="delete-import-description" className="mt-2 break-words text-12 leading-6 text-text-secondary">
              将从此工作台删除「{target.file_name}」的导入记录，以及它名下的{' '}
              {formatNumber(target.counts.players)} 名球员、{formatNumber(target.counts.clubs)} 家俱乐部和{' '}
              {formatNumber(target.counts.nations)} 个国家条目快照、字段质量记录。
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-panel border border-line-subtle bg-surface-2/70 px-4 py-3.5 text-12 leading-6 text-text-secondary">
          <p className="flex items-start gap-2 font-semibold text-text-primary">
            <ShieldIcon size={16} className="mt-0.5 shrink-0 text-accent" />
            不会删除原始 FM 存档，也不会修改它的 SHA256。
          </p>
          {isActive ? (
            <p className="mt-2 pl-6">
              {replacement
                ? `这是当前导入。确认后会先切换到「${replacement.file_name}」，并重置球员库筛选与分页；列表、当前概览和质量数据随后刷新。`
                : '这是当前导入，但另一个导入仍在进行中，暂时无法切换，请稍后再试。'}
            </p>
          ) : (
            <p className="mt-2 pl-6">当前选中的导入不受影响；删除后列表与记录计数会刷新。</p>
          )}
        </div>

        {blocked && !isActive ? (
          <p className="mt-3 text-12 text-danger" role="alert">
            这是最后一个导入记录，不能删除。请先导入另一个存档。
          </p>
        ) : null}
        {error ? (
          <p
            className="mt-3 rounded-control border border-danger/35 bg-danger/10 px-3 py-2 text-12 leading-5 text-danger"
            role="alert"
            data-testid="delete-import-error"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={busy} autoFocus data-testid="delete-import-cancel">
            取消
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy || blocked} data-testid="delete-import-confirm">
            {busy ? (
              <>
                <Spinner size={14} />
                正在删除…
              </>
            ) : (
              <>
                <TrashIcon size={14} />
                删除导入
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

function OverviewStat({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: string;
  hint: string;
  accent?: boolean;
}) {
  return (
    <div className="flex min-h-[122px] flex-col justify-between rounded-panel border border-line-subtle bg-surface-2/60 px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-12 font-medium text-text-secondary">{label}</span>
        {accent ? <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" /> : null}
      </div>
      <div>
        <div
          className={`font-mono text-28 font-semibold leading-none tracking-tight tabular-nums ${
            accent ? 'text-accent' : 'text-text-primary'
          }`}
        >
          {value}
        </div>
        <div className="mt-2 truncate text-11 text-text-muted" title={hint}>
          {hint}
        </div>
      </div>
    </div>
  );
}

// 存档导入对象的状态（ready / running / failed）与字段四态分开：
// 依然用形状、纹理与文字编码，不只依赖颜色。
function SaveStatusBadge({ status }: { status: ImportStatus }) {
  const meta = {
    ready: {
      label: '就绪',
      tone: 'border-[color-mix(in_srgb,var(--color-status-verified)_40%,transparent)] bg-[var(--color-accent-subtle)] text-[var(--color-status-verified)]',
      mark: 'bg-current',
    },
    running: {
      label: '导入中',
      tone: 'border-dashed border-[var(--color-status-unconfirmed)] bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--color-status-unconfirmed)_14%,transparent)_0_4px,transparent_4px_8px)] text-[var(--color-status-unconfirmed)]',
      mark: 'rounded-full border border-dashed border-current bg-transparent',
    },
    failed: {
      label: '失败',
      tone: 'border-[var(--color-status-missing)] bg-transparent text-[var(--color-status-missing)]',
      mark: 'rounded-full border border-current bg-transparent',
    },
  }[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-chip border px-2 py-0.5 text-10 font-semibold leading-4 ${meta.tone}`}
      data-status={status}
    >
      <span className={`h-1.5 w-1.5 shrink-0 ${meta.mark}`} aria-hidden="true" />
      {meta.label}
    </span>
  );
}
