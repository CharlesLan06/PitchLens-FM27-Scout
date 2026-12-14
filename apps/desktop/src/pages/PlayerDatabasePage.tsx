import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import type {
  ImportStatus,
  PlayerListItem,
  PlayerSearchResult,
  PositionCode,
  SortField,
} from '@shared/types';
import {
  ATTRIBUTE_GROUPS,
  POSITION_LABELS,
  STATUS_META,
  formatNumber,
  positionGroupLabel,
  positionLabel,
} from '@shared/labels';
import { api, errorMessage } from '../lib/api';
import {
  EMPTY_DRAFT,
  loadPlayerLibraryState,
  savePlayerLibraryState,
  type AppliedFilters,
  type FilterDraft,
} from '../lib/playerLibraryState';
import { CA_PA_MAX } from '../lib/constants';
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ColumnsIcon,
  DownloadIcon,
  InfoIcon,
  RefreshIcon,
  SearchIcon,
  SlidersIcon,
  UserIcon,
} from '../components/icons';
import {
  EmptyState,
  ErrorPanel,
  Notice,
  PageLoading,
  SectionHeader,
  Spinner,
  StatusBadge,
  StatusDot,
  useToast,
} from '../components/ui';

const POSITION_CODES: PositionCode[] = [
  'GK',
  'SW',
  'DL',
  'DC',
  'DR',
  'DM',
  'ML',
  'MC',
  'MR',
  'AML',
  'AMC',
  'AMR',
  'STC',
  'WBL',
  'WBR',
];

const COLUMN_LABELS: Record<string, string> = {
  name: '球员',
  age: '年龄',
  nation: '国籍',
  club_name: '俱乐部',
  primary_position: '位置',
  ca: 'CA',
  pa: 'PA',
  quality_status: '快照质量',
};

const SORTABLE = new Set(['name', 'age', 'ca', 'pa', 'club_name', 'primary_position']);

const columnHelper = createColumnHelper<PlayerListItem>();

const columns: ColumnDef<PlayerListItem, never>[] = [
  columnHelper.accessor('name', {
    id: 'name',
    header: '球员',
    size: 230,
    enableSorting: true,
    cell: (info) => {
      const player = info.row.original;
      return (
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-10 font-semibold text-muted">
            {(player.name ?? '?').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="truncate text-12 font-semibold text-ink">
              {player.name ?? '未知球员'}
            </div>
            <div className="font-mono text-9 text-faint">#{player.player_uid}</div>
          </div>
        </div>
      );
    },
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor('age', {
    id: 'age',
    header: '年龄',
    size: 70,
    enableSorting: true,
    cell: (info) => (
      <span className="font-mono text-12 text-text-primary">
        {info.getValue() ?? '—'}
      </span>
    ),
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor((row) => row.nation.label, {
    id: 'nation',
    header: '国籍',
    size: 126,
    enableSorting: false,
    cell: (info) => {
      const nation = info.row.original.nation;
      const placeholder = nation.label.startsWith('#');
      return (
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`truncate text-12 ${
              placeholder ? 'font-mono text-warning' : 'text-text-primary'
            }`}
            title={nation.note ?? nation.label}
            data-testid="nation-cell"
          >
            {nation.label}
          </span>
          {nation.status !== 'verified' ? <StatusDot status={nation.status} /> : null}
        </div>
      );
    },
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor((row) => row.club.name, {
    id: 'club_name',
    header: '俱乐部',
    size: 200,
    enableSorting: true,
    cell: (info) => (
      <span className="truncate text-12 text-text-primary" title={info.getValue() ?? ''}>
        {info.getValue() ?? '—'}
      </span>
    ),
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor((row) => row.position.primary, {
    id: 'primary_position',
    header: '位置',
    size: 108,
    enableSorting: true,
    cell: (info) => {
      const position = info.row.original.position;
      return (
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-12 text-text-primary">
            {positionLabel(position.primary)}
          </span>
          <span className="truncate text-9 text-faint">
            {positionGroupLabel(position.group)}
          </span>
        </div>
      );
    },
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor((row) => row.ability.ca, {
    id: 'ca',
    header: 'CA',
    size: 82,
    enableSorting: true,
    cell: (info) => {
      const { ca, status } = info.row.original.ability;
      return (
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-12 text-status-verified">{ca ?? '—'}</span>
          {status !== 'verified' ? <StatusDot status={status} /> : null}
        </div>
      );
    },
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor((row) => row.ability.pa, {
    id: 'pa',
    header: 'PA',
    size: 82,
    enableSorting: true,
    cell: (info) => {
      const { pa, status } = info.row.original.ability;
      return (
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-12 text-info">{pa ?? '—'}</span>
          {status !== 'verified' ? <StatusDot status={status} /> : null}
        </div>
      );
    },
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor('quality_status', {
    id: 'quality_status',
    header: '快照质量',
    size: 104,
    enableSorting: false,
    cell: (info) => <StatusBadge status={info.getValue()} compact />,
  }) as ColumnDef<PlayerListItem, never>,
];

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : Number.NaN;
}

function buildDraftFilters(draft: FilterDraft): { filters: AppliedFilters; error: string | null } {
  const ageMin = parseOptionalNumber(draft.ageMin);
  const ageMax = parseOptionalNumber(draft.ageMax);
  const caMin = parseOptionalNumber(draft.caMin);
  const caMax = parseOptionalNumber(draft.caMax);
  const paMin = parseOptionalNumber(draft.paMin);
  const paMax = parseOptionalNumber(draft.paMax);
  const numeric = [ageMin, ageMax, caMin, caMax, paMin, paMax];
  if (numeric.some((value) => Number.isNaN(value))) {
    return { filters: {}, error: '年龄与能力范围必须是数字。' };
  }
  if (
    (ageMin !== undefined && (!Number.isInteger(ageMin) || ageMin < 0)) ||
    (ageMax !== undefined && (!Number.isInteger(ageMax) || ageMax < 0))
  ) {
    return { filters: {}, error: '年龄必须是非负整数。' };
  }
  if (ageMin !== undefined && ageMax !== undefined && ageMin > ageMax) {
    return { filters: {}, error: '年龄最小值不能大于最大值。' };
  }
  if (
    (caMin !== undefined && (caMin < 0 || caMin > CA_PA_MAX)) ||
    (caMax !== undefined && (caMax < 0 || caMax > CA_PA_MAX))
  ) {
    return { filters: {}, error: `CA 范围应在 0–${CA_PA_MAX} 之间。` };
  }
  if (caMin !== undefined && caMax !== undefined && caMin > caMax) {
    return { filters: {}, error: 'CA 最小值不能大于最大值。' };
  }
  if (
    (paMin !== undefined && (paMin < 0 || paMin > CA_PA_MAX)) ||
    (paMax !== undefined && (paMax < 0 || paMax > CA_PA_MAX))
  ) {
    return { filters: {}, error: `PA 范围应在 0–${CA_PA_MAX} 之间。` };
  }
  if (paMin !== undefined && paMax !== undefined && paMin > paMax) {
    return { filters: {}, error: 'PA 最小值不能大于最大值。' };
  }

  const filters: AppliedFilters = {};
  const query = draft.query.trim();
  if (query) filters.query = query;
  if (ageMin !== undefined) filters.ageMin = ageMin;
  if (ageMax !== undefined) filters.ageMax = ageMax;
  if (caMin !== undefined) filters.caMin = caMin;
  if (caMax !== undefined) filters.caMax = caMax;
  if (paMin !== undefined) filters.paMin = paMin;
  if (paMax !== undefined) filters.paMax = paMax;
  if (draft.club.trim()) filters.clubName = draft.club.trim();
  if (draft.positions.length > 0) filters.positions = draft.positions;

  const nationRaw = draft.nation.trim();
  if (nationRaw) {
    if (nationRaw.startsWith('#')) {
      const id = Number(nationRaw.slice(1));
      if (!Number.isInteger(id) || id < 0) {
        return { filters: {}, error: '国籍占位格式应为 #<nation_id>，例如 #170。' };
      }
      filters.nationIds = [id];
      filters.nationLabel = nationRaw;
    } else {
      filters.nationName = nationRaw;
      filters.nationLabel = nationRaw;
    }
  }

  return { filters, error: null };
}

function toSearchParams(
  importId: string,
  filters: AppliedFilters,
  page: number,
  pageSize: number,
  sorting: SortingState,
) {
  const first = sorting[0];
  const sortBy = (first?.id ?? 'name') as SortField;
  const { nationLabel: _nationLabel, ...backendFilters } = filters;
  return {
    ...backendFilters,
    importId,
    page,
    pageSize,
    sortBy: SORTABLE.has(sortBy) ? sortBy : 'name',
    sortDir: first?.desc ? ('desc' as const) : ('asc' as const),
  };
}

export function PlayerDatabasePage({
  importId,
  importStatus,
  onOpenPlayer,
}: {
  importId: string;
  importStatus: ImportStatus;
  onOpenPlayer: (playerUid: number) => void;
}) {
  const toast = useToast();
  // Restore the previous in-session view state for this import (filter draft,
  // applied filters, page, sort and column visibility). This is what makes
  // opening a player profile and returning keep the exact list state.
  const [restoredState] = useState(() => loadPlayerLibraryState(importId));
  const [draft, setDraft] = useState<FilterDraft>(restoredState?.draft ?? EMPTY_DRAFT);
  const [applied, setApplied] = useState<AppliedFilters>(restoredState?.applied ?? {});
  const [formError, setFormError] = useState<string | null>(null);
  const [page, setPage] = useState(restoredState?.page ?? 1);
  const [pageSize, setPageSize] = useState(restoredState?.pageSize ?? 50);
  const [sorting, setSorting] = useState<SortingState>(
    restoredState?.sorting ?? [{ id: 'ca', desc: true }],
  );
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    restoredState?.columnVisibility ?? {},
  );
  const [result, setResult] = useState<PlayerSearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(restoredState?.filtersOpen ?? true);
  const requestSeq = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);

  // The header is sticky inside the scroll container. Offset virtual rows by
  // its real height so the first row is not hidden underneath it (and remains
  // clickable).
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const measure = () => setHeaderHeight(header.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (applied.query) count += 1;
    if (applied.ageMin !== undefined || applied.ageMax !== undefined) count += 1;
    if (applied.caMin !== undefined || applied.caMax !== undefined) count += 1;
    if (applied.paMin !== undefined || applied.paMax !== undefined) count += 1;
    if (applied.clubName) count += 1;
    if (applied.nationIds?.length || applied.nationName) count += 1;
    if (applied.positions?.length) count += 1;
    return count;
  }, [applied]);

  useEffect(() => {
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    setLoading(true);
    setError(null);
    api.player
      .search(toSearchParams(importId, applied, page, pageSize, sorting))
      .then((data) => {
        if (seq !== requestSeq.current) return;
        setResult(data);
      })
      .catch((cause) => {
        if (seq !== requestSeq.current) return;
        setError(errorMessage(cause));
      })
      .finally(() => {
        if (seq !== requestSeq.current) return;
        setLoading(false);
      });
  }, [importId, applied, page, pageSize, sorting, reloadKey]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [page, applied, sorting, pageSize]);

  useEffect(() => {
    savePlayerLibraryState(importId, {
      draft,
      applied,
      page,
      pageSize,
      sorting: sorting.map(({ id, desc }) => ({ id, desc })),
      columnVisibility,
      filtersOpen,
    });
  }, [importId, draft, applied, page, pageSize, sorting, columnVisibility, filtersOpen]);

  const rows = result?.items ?? [];

  const table = useReactTable({
    data: rows,
    columns: columns as ColumnDef<PlayerListItem, unknown>[],
    state: { sorting, columnVisibility },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      setSorting(next);
      setPage(1);
    },
    onColumnVisibilityChange: setColumnVisibility,
    manualSorting: true,
    enableSortingRemoval: false,
    manualPagination: true,
    pageCount: result?.page_count ?? -1,
    getCoreRowModel: getCoreRowModel(),
  });

  const visibleColumns = table.getVisibleLeafColumns();
  const gridTemplate = visibleColumns.map((column) => `${column.getSize()}px`).join(' ');
  const minWidth = visibleColumns.reduce((total, column) => total + column.getSize(), 0);
  const tableRows = table.getRowModel().rows;

  const virtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 44,
    overscan: 12,
  });

  const pageCount = result?.page_count ?? 0;
  const total = result?.total ?? 0;

  const applyFilters = () => {
    const { filters, error: validationError } = buildDraftFilters(draft);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setFormError(null);
    setApplied(filters);
    setPage(1);
  };

  const resetFilters = () => {
    setDraft(EMPTY_DRAFT);
    setApplied({});
    setFormError(null);
    setPage(1);
  };

  const updateDraft = <K extends keyof FilterDraft>(key: K, value: FilterDraft[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
  };

  const togglePosition = (code: PositionCode) => {
    setDraft((previous) => ({
      ...previous,
      positions: previous.positions.includes(code)
        ? previous.positions.filter((item) => item !== code)
        : [...previous.positions, code],
    }));
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setExporting(format);
    try {
      const { nationLabel: _nationLabel, ...backendFilters } = applied;
      const params = { ...backendFilters, importId };
      const exportResult =
        format === 'csv' ? await api.export.csv(params) : await api.export.xlsx(params);
      toast.push(
        'success',
        `已导出 ${formatNumber(exportResult.row_count)} 行到 ${exportResult.path}`,
      );
    } catch (cause) {
      toast.push('error', `导出失败：${errorMessage(cause)}`);
    } finally {
      setExporting(null);
    }
  };

  const nationRaw = draft.nation.trim();
  const nationPlaceholderValid =
    !nationRaw || !nationRaw.startsWith('#') || /^#\d+$/.test(nationRaw);

  return (
    <div className="space-y-4">
      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-1.5 flex items-center gap-2 text-11 font-semibold uppercase tracking-[0.14em] text-info">
              <UserIcon size={14} />
              Player database
            </div>
            <h1 className="text-22 font-semibold tracking-tight text-ink">球员库</h1>
            <p className="mt-1 text-12 text-muted">
              服务端分页与排序 · 当前导入{' '}
              <span className="font-mono text-11 text-text-primary">{importId.slice(0, 8)}</span>{' '}
              · 表格只加载列表字段，完整属性在球员详情中查询。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => handleExport('csv')}
              disabled={exporting !== null || importStatus !== 'ready'}
              data-testid="export-csv"
            >
              {exporting === 'csv' ? <Spinner size={14} /> : <DownloadIcon size={14} />}
              CSV
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => handleExport('xlsx')}
              disabled={exporting !== null || importStatus !== 'ready'}
              data-testid="export-xlsx"
            >
              {exporting === 'xlsx' ? <Spinner size={14} /> : <DownloadIcon size={14} />}
              XLSX
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
            >
              <SlidersIcon size={14} />
              筛选{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              <ChevronDownIcon
                size={13}
                className={`transition ${filtersOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        </div>

        {importStatus === 'running' ? (
          <div className="mt-4">
            <Notice tone="warn" title="导入尚未完成">
              当前导入仍在运行，球员库可能暂时为空。完成后刷新即可查询。
            </Notice>
          </div>
        ) : importStatus === 'failed' ? (
          <div className="mt-4">
            <Notice tone="danger" title="该导入失败">
              请切换到 ready 的导入，或在“导入存档”页面重新导入。
            </Notice>
          </div>
        ) : null}

        {filtersOpen ? (
          <div className="mt-4 rounded-panel border border-line-soft bg-surface-2 p-3.5" data-testid="filter-panel">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="xl:col-span-2">
                <label className="label" htmlFor="player-query">
                  关键词
                </label>
                <div className="relative">
                  <SearchIcon
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
                  />
                  <input
                    id="player-query"
                    className="input pl-9"
                    placeholder="姓名 / 俱乐部 / UID 子串"
                    value={draft.query}
                    onChange={(event) => updateDraft('query', event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') applyFilters();
                    }}
                    data-testid="player-search-input"
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="club-filter">
                  俱乐部
                </label>
                <input
                  id="club-filter"
                  className="input"
                  placeholder="俱乐部名称子串"
                  value={draft.club}
                  onChange={(event) => updateDraft('club', event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') applyFilters();
                  }}
                  data-testid="club-filter"
                />
              </div>
              <div>
                <label className="label" htmlFor="nation-filter">
                  国籍
                </label>
                <input
                  id="nation-filter"
                  className={`input ${nationPlaceholderValid ? '' : 'border-danger/60'}`}
                  placeholder="英格兰 或 #170"
                  value={draft.nation}
                  onChange={(event) => updateDraft('nation', event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') applyFilters();
                  }}
                  data-testid="nation-filter"
                />
                <div className="mt-1 text-9 leading-3 text-faint">
                  {nationRaw.startsWith('#') ? (
                    nationPlaceholderValid ? (
                      <>按 nation_id 精确匹配（占位回退）</>
                    ) : (
                      <span className="text-danger">格式：#&lt;nation_id&gt;</span>
                    )
                  ) : (
                    <>名称优先；未映射国家会显示 #id 占位</>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <label className="label" htmlFor="age-min">
                  年龄 ≥
                </label>
                <input
                  id="age-min"
                  className="input"
                  inputMode="numeric"
                  placeholder="不限"
                  value={draft.ageMin}
                  onChange={(event) => updateDraft('ageMin', event.target.value)}
                  data-testid="age-min"
                />
              </div>
              <div>
                <label className="label" htmlFor="age-max">
                  年龄 ≤
                </label>
                <input
                  id="age-max"
                  className="input"
                  inputMode="numeric"
                  placeholder="不限"
                  value={draft.ageMax}
                  onChange={(event) => updateDraft('ageMax', event.target.value)}
                  data-testid="age-max"
                />
              </div>
              <div>
                <label className="label" htmlFor="ca-min">
                  CA ≥
                </label>
                <input
                  id="ca-min"
                  className="input"
                  inputMode="numeric"
                  placeholder="1"
                  value={draft.caMin}
                  onChange={(event) => updateDraft('caMin', event.target.value)}
                  data-testid="ca-min"
                />
              </div>
              <div>
                <label className="label" htmlFor="ca-max">
                  CA ≤
                </label>
                <input
                  id="ca-max"
                  className="input"
                  inputMode="numeric"
                  placeholder="200"
                  value={draft.caMax}
                  onChange={(event) => updateDraft('caMax', event.target.value)}
                  data-testid="ca-max"
                />
              </div>
              <div>
                <label className="label" htmlFor="pa-min">
                  PA ≥
                </label>
                <input
                  id="pa-min"
                  className="input"
                  inputMode="numeric"
                  placeholder="1"
                  value={draft.paMin}
                  onChange={(event) => updateDraft('paMin', event.target.value)}
                  data-testid="pa-min"
                />
              </div>
              <div>
                <label className="label" htmlFor="pa-max">
                  PA ≤
                </label>
                <input
                  id="pa-max"
                  className="input"
                  inputMode="numeric"
                  placeholder="200"
                  value={draft.paMax}
                  onChange={(event) => updateDraft('paMax', event.target.value)}
                  data-testid="pa-max"
                />
              </div>
            </div>

            <div className="mt-3">
              <div className="label">位置（可多选）</div>
              <div className="flex flex-wrap gap-1.5">
                {POSITION_CODES.map((code) => {
                  const active = draft.positions.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      className="chip-button"
                      data-active={active}
                      onClick={() => togglePosition(code)}
                      title={POSITION_LABELS[code]}
                      data-testid={`position-${code}`}
                    >
                      {code}
                    </button>
                  );
                })}
              </div>
            </div>

            {formError ? (
              <div className="mt-2 text-11 text-danger">{formError}</div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-10 text-faint">
                当前条件：
                {activeFilterCount === 0 ? (
                  '全部球员'
                ) : (
                  <>
                    {applied.query ? `关键词「${applied.query}」 ` : ''}
                    {applied.positions?.length ? `位置 ${applied.positions.join('/')} ` : ''}
                    {applied.nationLabel ? `国籍「${applied.nationLabel}」 ` : ''}
                    {applied.clubName ? `俱乐部「${applied.clubName}」 ` : ''}
                  </>
                )}
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn btn-ghost" onClick={resetFilters} data-testid="reset-filters">
                  重置
                </button>
                <button type="button" className="btn btn-primary" onClick={applyFilters} data-testid="apply-filters">
                  应用筛选
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-14 font-semibold text-ink">球员列表</h2>
              <span className="chip font-mono">{formatNumber(total)} 人</span>
              {loading ? <Spinner size={13} className="text-status-verified" /> : null}
            </div>
            <div className="mt-0.5 text-10 text-faint" data-testid="pager-label">
              {result
                ? `第 ${result.page} / ${Math.max(result.page_count, 1)} 页 · 每页 ${result.page_size} · 查询 ${result.elapsed_ms.toFixed(1)} ms`
                : '等待查询'}
              {result?.warnings.length ? ` · ${result.warnings.join('；')}` : ''}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <details className="relative">
              <summary className="btn btn-ghost list-none [&::-webkit-details-marker]:hidden">
                <ColumnsIcon size={14} />
                列
              </summary>
              <div className="card absolute right-0 z-30 mt-2 w-44 p-2">
                {table.getAllLeafColumns().map((column) => (
                  <label
                    key={column.id}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-11 text-text-primary hover:bg-surface-2"
                  >
                    <input
                      type="checkbox"
                      checked={column.getIsVisible()}
                      onChange={column.getToggleVisibilityHandler()}
                      className="accent-accent"
                      data-testid={`column-toggle-${column.id}`}
                    />
                    {COLUMN_LABELS[column.id] ?? column.id}
                  </label>
                ))}
              </div>
            </details>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={loading}
              title="刷新"
            >
              <RefreshIcon size={14} />
            </button>
            <select
              className="select h-9 w-[104px]"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              aria-label="每页数量"
              data-testid="page-size"
            >
              {[25, 50, 100, 200].map((size) => (
                <option key={size} value={size}>
                  {size} 条/页
                </option>
              ))}
            </select>
          </div>
        </div>

        {error ? (
          <div className="p-4">
            <ErrorPanel
              title="球员库加载失败"
              message={error}
              onRetry={() => setReloadKey((key) => key + 1)}
            />
          </div>
        ) : (
          <div className="relative">
            <div
              ref={scrollRef}
              className="relative overflow-auto"
              style={{ height: 'min(58vh, 560px)' }}
              data-testid="player-table"
            >
              <div style={{ minWidth }}>
                <div
                  ref={headerRef}
                  className="sticky top-0 z-20 grid border-b border-line bg-sticky/97 backdrop-blur"
                  style={{ gridTemplateColumns: gridTemplate }}
                >
                  {table.getHeaderGroups().map((headerGroup) =>
                    headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sorted = header.column.getIsSorted();
                      return (
                        <div
                          key={header.id}
                          className={`flex items-center gap-1 px-3 py-2.5 text-10 font-semibold uppercase tracking-wider ${
                            sorted ? 'text-status-verified' : 'text-faint'
                          }`}
                        >
                          {canSort ? (
                            <button
                              type="button"
                              className="flex items-center gap-1 hover:text-ink"
                              onClick={header.column.getToggleSortingHandler()}
                              data-testid={`sort-${header.column.id}`}
                            >
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              <span className="text-9">
                                {sorted === 'asc' ? '▲' : sorted === 'desc' ? '▼' : '↕'}
                              </span>
                            </button>
                          ) : (
                            flexRender(header.column.columnDef.header, header.getContext())
                          )}
                        </div>
                      );
                    }),
                  )}
                </div>

                <div style={{ height: virtualizer.getTotalSize() + headerHeight, position: 'relative' }}>
                  {virtualizer.getVirtualItems().map((virtualRow) => {
                    const row = tableRows[virtualRow.index];
                    if (!row) return null;
                    const player = row.original;
                    return (
                      <div
                        key={row.id}
                        role="row"
                        tabIndex={0}
                        onClick={() => onOpenPlayer(player.player_uid)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onOpenPlayer(player.player_uid);
                          }
                        }}
                        data-testid={`player-row-${player.player_uid}`}
                        className="absolute left-0 top-0 grid w-full cursor-pointer items-center border-b border-line-soft/70 text-text-primary transition hover:bg-accent/[0.045] focus:bg-accent/[0.06] focus:outline-none"
                        style={{
                          height: virtualRow.size,
                          transform: `translateY(${headerHeight + virtualRow.start}px)`,
                          gridTemplateColumns: gridTemplate,
                        }}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <div key={cell.id} className="min-w-0 overflow-hidden px-3 py-2">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>

              {!loading && tableRows.length === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center bg-sticky/85">
                  <EmptyState
                    testId="database-empty"
                    icon={<SearchIcon size={20} />}
                    title={activeFilterCount > 0 ? '没有匹配的球员' : '这个导入还没有球员'}
                    description={
                      activeFilterCount > 0
                        ? applied.query
                          ? `关键词「${applied.query}」与当前筛选条件没有命中任何球员。可以放宽条件或重置筛选。`
                          : '当前筛选条件没有命中任何球员。可以放宽条件或重置筛选。'
                        : '确认该导入状态为 ready，或重新导入存档。'
                    }
                    action={
                      activeFilterCount > 0 ? (
                        <button type="button" className="btn" onClick={resetFilters}>
                          重置筛选
                        </button>
                      ) : undefined
                    }
                  />
                </div>
              ) : null}

              {loading && tableRows.length === 0 ? (
                <PageLoading
                  variant="table"
                  rows={9}
                  label="正在查询球员…"
                  testId="database-loading"
                  className="absolute inset-0 bg-sticky/85 p-3"
                />
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-4 py-3">
              <div className="flex items-center gap-1.5 text-10 text-faint">
                <InfoIcon size={12} />
                点击行打开球员详情 · 快照质量不整体视为 verified
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-11 text-muted">
                  {page} / {Math.max(pageCount, 1)}
                </span>
                <button
                  type="button"
                  className="btn h-8 w-8 px-0"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  aria-label="上一页"
                  data-testid="pager-prev"
                >
                  <ChevronLeftIcon size={14} />
                </button>
                <button
                  type="button"
                  className="btn h-8 w-8 px-0"
                  disabled={page >= pageCount || loading || pageCount === 0}
                  onClick={() => setPage((current) => current + 1)}
                  aria-label="下一页"
                  data-testid="pager-next"
                >
                  <ChevronRightIcon size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3 px-1 text-10 text-faint">
        <span>
          <span className="text-status-verified">已验证</span> {STATUS_META.verified.description}
        </span>
        <span>
          <span className="text-warning">未确认</span> {STATUS_META.unconfirmed.description}
        </span>
        <span>属性分组：{ATTRIBUTE_GROUPS.map((group) => group.label).join(' / ')}</span>
      </div>
    </div>
  );
}
