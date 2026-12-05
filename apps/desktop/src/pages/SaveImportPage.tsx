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
  DatabaseIcon,
  FolderIcon,
  InfoIcon,
  RefreshIcon,
  UploadIcon,
} from '../components/icons';
import {
  EmptyState,
  ErrorPanel,
  Metric,
  Notice,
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

function statusBadge(status: SaveImport['status']) {
  if (status === 'ready') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/25 bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
        <span className="h-1 w-1 rounded-full bg-emerald-400" />
        就绪
      </span>
    );
  }
  if (status === 'running') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/25 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
        <span className="h-1 w-1 animate-pulse rounded-full bg-amber-400" />
        导入中
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-400/25 bg-rose-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
      <span className="h-1 w-1 rounded-full bg-rose-400" />
      失败
    </span>
  );
}

const QUALITY_ITEMS = [
  { key: 'verified', label: '已验证', tone: 'text-emerald-300', bar: 'bg-emerald-400' },
  { key: 'unconfirmed', label: '未确认', tone: 'text-amber-300', bar: 'bg-amber-400' },
  { key: 'missing', label: '缺失', tone: 'text-rose-300', bar: 'bg-rose-400' },
  { key: 'not_applicable', label: '不适用', tone: 'text-slate-300', bar: 'bg-slate-500' },
] as const;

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

  return (
    <div className="space-y-5">
      <section className="card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-20 -top-28 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-2xl">
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300/80">
              <DatabaseIcon size={14} />
              Save import
            </div>
            <h1 className="text-[22px] font-semibold tracking-tight text-ink">导入真实存档</h1>
            <p className="mt-1.5 text-[12px] leading-5 text-muted">
              通过本机 Python sidecar 解析 Football Manager 存档，写入球员库。所有解析结果都带有
              field_quality 字段级状态；<span className="text-slate-300">未验证的字段不会被伪装成已验证</span>。
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-faint">
              <span className="chip">
                <FolderIcon size={12} /> 本地文件，不上传
              </span>
              <span className="chip">FM27 · build 27.1.1+2511875 已对拍</span>
              <span className="chip">v1.1 才支持自动检测存档变化</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              className="btn btn-primary h-10 px-5 text-[13px]"
              onClick={handleImport}
              disabled={importing}
              data-testid="import-save"
            >
              {importing ? <Spinner size={15} /> : <UploadIcon size={16} />}
              {importing ? '正在导入…' : '选择存档并导入'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onRefresh} disabled={importing}>
              <RefreshIcon size={14} />
              刷新导入列表
            </button>
          </div>
        </div>

        {importing || progress ? (
          <div className="relative mt-5 rounded-xl border border-line bg-[#090f17] p-4" data-testid="import-progress">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-ink">
                {importing ? <Spinner size={14} /> : <CheckIcon size={14} />}
                {importing
                  ? STAGE_LABELS[progress?.stage ?? ''] ?? progress?.stage ?? '准备中'
                  : '导入流程完成'}
              </div>
              <span className="font-mono text-[12px] text-emerald-300">
                {Math.round(progress?.percent ?? 0)}%
              </span>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-300"
                style={{ width: `${Math.max(2, progress?.percent ?? 0)}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-faint">
              {BUILD_STAGE_ORDER.filter((stage) => stage !== 'done').map((stage, index) => (
                <span
                  key={stage}
                  className={
                    index <= stageIndex || (!importing && progress?.stage === 'done')
                      ? 'text-emerald-300/90'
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
          <div className="relative mt-4">
            <ErrorPanel
              title="导入失败"
              message={importError}
              onRetry={handleImport}
              compact
            />
          </div>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.45fr_1fr]">
        <section className="card p-5">
          <SectionHeader
            title="当前导入"
            subtitle={
              active
                ? `${active.file_name} · ${formatDate(active.completed_at ?? active.started_at)}`
                : '尚未选择导入'
            }
            right={active ? statusBadge(active.status) : undefined}
          />

          {!active ? (
            <EmptyState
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
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Metric
                  label="球员"
                  value={formatNumber(active.counts.players)}
                  hint="snapshot 行"
                  accent
                />
                <Metric label="俱乐部" value={formatNumber(active.counts.clubs)} />
                <Metric label="国家" value={formatNumber(active.counts.nations)} />
                <Metric label="导入耗时" value={formatDuration(active.timings.total_ms)} />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="card-flat px-3.5 py-3">
                  <div className="text-[10px] uppercase tracking-wider text-faint">Build</div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-[12px] text-ink">
                    {active.build ?? '未知'}
                    {active.known_build ? (
                      <span className="rounded bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-sans font-semibold text-emerald-300">
                        已验证 build
                      </span>
                    ) : (
                      <span className="rounded bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-sans font-semibold text-amber-300">
                        实验性 build
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[10px] text-faint">
                    game_version {active.game_version}
                    {active.fmsave_version ? ` · fmsave ${active.fmsave_version}` : ''}
                  </div>
                </div>
                <div className="card-flat px-3.5 py-3">
                  <div className="text-[10px] uppercase tracking-wider text-faint">存档信息</div>
                  <div className="mt-1 truncate text-[12px] text-ink" title={active.file_name}>
                    {active.file_name}
                  </div>
                  <div className="mt-1 text-[10px] text-faint">
                    {formatBytes(active.file_size_bytes)} · {formatDate(active.started_at)}
                  </div>
                </div>
                <div className="card-flat px-3.5 py-3">
                  <div className="text-[10px] uppercase tracking-wider text-faint">年龄结构</div>
                  <div className="mt-1 font-mono text-[12px] text-ink">
                    {activeSummary
                      ? `${formatDecimal(activeSummary.age.min, 0)} – ${formatDecimal(
                          activeSummary.age.max,
                          0,
                        )} 岁`
                      : '—'}
                  </div>
                  <div className="mt-1 text-[10px] text-faint">
                    {activeSummary
                      ? `平均 ${formatDecimal(activeSummary.age.avg)} 岁 · CA 可用 ${formatNumber(
                          activeSummary.ability.ca_available,
                        )}`
                      : '摘要加载后显示'}
                  </div>
                </div>
              </div>

              {!active.known_build ? (
                <div className="mt-4">
                  <Notice tone="warn" title="实验性数据">
                    该 build 未经 fmsave 验证，字段语义可能不准确。你仍可浏览与导出，但请不要把
                    “unconfirmed” 字段当作已验证结论。此提示会持续显示在应用顶部，直到关闭或切换到已知
                    build 的导入。
                  </Notice>
                </div>
              ) : null}

              {active.error_message ? (
                <div className="mt-4">
                  <ErrorPanel title="该导入失败" message={active.error_message} compact />
                </div>
              ) : null}

              {lastResult?.id === active.id ? (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-3 text-[12px] text-emerald-100">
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

        <section className="card p-5">
          <SectionHeader
            title="数据质量概览"
            subtitle="字段注册口径：每个注册字段一行（86 行，不含逐国家映射行）"
            right={
              registryQuality ? (
                <span className="chip font-mono" data-testid="quality-field-registry-total">
                  {formatNumber(registryTotal)} 行
                </span>
              ) : undefined
            }
          />
          {summaryLoading ? (
            <div className="grid grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="skeleton h-[78px]" />
              ))}
            </div>
          ) : registryQuality ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                {QUALITY_ITEMS.map((item) => {
                  const value = registryQuality[item.key];
                  const share = registryTotal > 0 ? Math.round((value / registryTotal) * 100) : 0;
                  return (
                    <div key={item.key} className="card-flat px-3.5 py-3" data-testid={`quality-${item.key}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-faint">
                          {item.label}
                        </span>
                        <span className={`font-mono text-[16px] font-semibold ${item.tone}`}>
                          {formatNumber(value)}
                        </span>
                      </div>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-3">
                        <div className={`h-full ${item.bar}`} style={{ width: `${share}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div
                className="mt-3 flex items-start gap-2 rounded-lg bg-[#0a111a] p-2.5 text-[10px] leading-4 text-faint"
                data-testid="nation-aggregate-note"
              >
                <InfoIcon size={13} className="mt-0.5 shrink-0" />
                <span>
                  这里只统计 <span className="font-mono">entity_uid=&apos;*&apos;</span> 的注册字段行：
                  球员 70 + 俱乐部 13 + 国家队聚合 3。nation.name 的 251 条逐国家行属于
                  “实体×字段”口径，不计入本组数字。
                  <br />
                  <span className="text-muted">
                    nation.name 为聚合字段：只看“适用国家”（存档中至少引用 1 名球员的国家）是否全部有名字。
                    本存档 251 个国家条目中 229 个有名字；其余 22 个为历史/停用国家条目
                    （<span className="font-mono">not_applicable</span>，存档中无任何球员），不参与聚合判定。
                    因此聚合行判为 <span className="font-mono">verified</span>（229/229 适用国家有名字）。
                    若 229 个适用国家中仍有缺名，聚合行才是 <span className="font-mono">unconfirmed</span>；
                    只有当 251 个条目全部有名字时，才谈得上 251/251。
                  </span>
                </span>
              </div>

              <details
                className="group mt-3 rounded-lg border border-line-soft bg-[#0a111a]"
                data-testid="quality-entity-details"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-[11px] font-medium text-muted hover:text-ink">
                  <span className="flex items-center gap-2">
                    <ChevronRightIcon
                      size={12}
                      className="transition-transform group-open:rotate-90"
                    />
                    查看实体 × 字段口径（含逐国家映射证据）
                  </span>
                  <span className="chip font-mono">{formatNumber(qualityTotal)} 行</span>
                </summary>
                <div className="border-t border-line-soft p-3">
                  <div className="grid grid-cols-2 gap-2">
                    {QUALITY_ITEMS.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between rounded-md bg-surface-1/70 px-2.5 py-2"
                        data-testid={`quality-entity-${item.key}`}
                      >
                        <span className="text-[10px] text-faint">{item.label}</span>
                        <span className={`font-mono text-[13px] font-semibold ${item.tone}`}>
                          {formatNumber(quality?.[item.key] ?? 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div
                    className="mt-2 flex items-center justify-between text-[10px] text-faint"
                    data-testid="quality-entity-total"
                  >
                    <span>实体×字段总行数</span>
                    <span className="font-mono">{formatNumber(qualityTotal)} 行</span>
                  </div>
                  <p className="mt-2 text-[10px] leading-4 text-faint">
                    该口径把每名球员、每家俱乐部、每个国家的具体字段证据都算作一行，包括
                    251 条 <span className="font-mono">nation.name</span> 映射行。它回答“有多少条证据”，
                    而不是“有多少个注册字段”。两种口径不可并排相加。
                  </p>
                </div>
              </details>
            </>
          ) : (
            <div className="text-[12px] text-muted">选择一个 ready 导入以查看质量数据。</div>
          )}

          {summaryError ? (
            <div className="mt-3">
              <ErrorPanel title="质量摘要加载失败" message={summaryError} compact />
            </div>
          ) : null}
        </section>
      </div>

      <section className="card p-5">
        <SectionHeader
          title="导入记录"
          subtitle="切换导入会清空球员库筛选与分页；默认选中最新 ready 导入"
          right={
            <span className="chip font-mono">{formatNumber(imports.length)} 个导入</span>
          }
        />
        {imports.length === 0 ? (
          <EmptyState
            icon={<UploadIcon size={20} />}
            title="暂无导入记录"
            description="导入完成后会在这里看到所有 save_import，包括失败与实验性 build。"
          />
        ) : (
          <div className="space-y-2" data-testid="import-list">
            {imports.map((item) => {
              const selected = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-pressed={selected}
                  data-testid={`import-row-${item.id}`}
                  className={`group flex w-full items-center gap-4 rounded-xl border px-4 py-3 text-left transition ${
                    selected
                      ? 'border-emerald-400/35 bg-emerald-400/[0.055]'
                      : 'border-line-soft bg-[#0b1119] hover:border-line hover:bg-[#0e1621]'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                      selected
                        ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                        : 'border-line bg-surface-2 text-muted'
                    }`}
                  >
                    <FolderIcon size={17} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[13px] font-semibold text-ink">
                        {item.file_name}
                      </span>
                      {statusBadge(item.status)}
                      {item.duplicate ? <span className="chip">重复复用</span> : null}
                      {!item.known_build ? (
                        <span className="rounded bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300">
                          实验性
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-faint">
                      <span className="font-mono">{item.build ?? 'build 未知'}</span>
                      <span>{formatNumber(item.counts.players)} 球员</span>
                      <span>{formatNumber(item.counts.clubs)} 俱乐部</span>
                      <span>耗时 {formatDuration(item.timings.total_ms)}</span>
                      <span>{formatDate(item.completed_at ?? item.started_at)}</span>
                      <span className="font-mono text-[9px]">{item.id.slice(0, 8)}</span>
                    </div>
                    {item.error_message ? (
                      <div className="mt-1 line-clamp-2 text-[10px] text-rose-300/80">
                        {item.error_message}
                      </div>
                    ) : null}
                  </div>
                  <span
                    className={`shrink-0 text-faint transition group-hover:translate-x-0.5 ${
                      selected ? 'text-emerald-300' : ''
                    }`}
                  >
                    <ChevronRightIcon size={16} />
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {entityRows.length > 0 ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-line-soft">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-surface-2 text-[10px] uppercase tracking-wider text-faint">
                <tr>
                  <th className="px-3 py-2 font-semibold">实体</th>
                  <th className="px-3 py-2 text-right font-semibold">已验证</th>
                  <th className="px-3 py-2 text-right font-semibold">未确认</th>
                  <th className="px-3 py-2 text-right font-semibold">缺失</th>
                  <th className="px-3 py-2 text-right font-semibold">不适用</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {entityRows.map(([entity, counts]) => (
                  <tr key={entity} className="text-slate-300">
                    <td className="px-3 py-2 font-mono text-[10px] uppercase">{entity}</td>
                    <td className="px-3 py-2 text-right font-mono text-emerald-300">
                      {counts.verified ?? 0}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-amber-300">
                      {counts.unconfirmed ?? 0}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-rose-300">
                      {counts.missing ?? 0}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-400">
                      {counts.not_applicable ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <div className="flex items-center gap-2 px-1 text-[10px] text-faint">
        <AlertIcon size={12} />
        本版本不实现存档自动检测或文件监听（v1.1 范围），也不会在后台修改你的存档文件。
      </div>
    </div>
  );
}
