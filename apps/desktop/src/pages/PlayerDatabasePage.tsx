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
  POSITION_LABELS,
  formatNumber,
  positionGroupLabel,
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
} from '../components/icons';
import {
  EmptyState,
  ErrorPanel,
  Notice,
  PageHeader,
  PageLoading,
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

const SORT_LABELS: Record<string, string> = {
  name: '姓名',
  age: '年龄',
  ca: 'CA',
  pa: 'PA',
  club_name: '俱乐部',
  primary_position: '位置',
};

const SORTABLE = new Set(['name', 'age', 'ca', 'pa', 'club_name', 'primary_position']);

const columnHelper = createColumnHelper<PlayerListItem>();

function abilityTone(status: PlayerListItem['ability']['status'], kind: 'ca' | 'pa'): string {
  if (status === 'verified') return kind === 'ca' ? 'text-status-verified' : 'text-info';
  if (status === 'unconfirmed') return 'text-warning';
  return 'text-text-muted';
}

const columns: ColumnDef<PlayerListItem, never>[] = [
  columnHelper.accessor('name', {
    id: 'name',
    header: '球员',
    size: 210,
    enableSorting: true,
    cell: (info) => {
      const player = info.row.original;
      return (
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-subtle bg-accent-subtle text-11 font-bold text-accent">
            {(player.name ?? '?').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="truncate text-13 font-semibold text-text-primary">
              {player.name ?? '未知球员'}
            </div>
            <div className="font-mono text-10 text-text-muted">#{player.player_uid}</div>
          </div>
        </div>
      );
    },
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor('age', {
    id: 'age',
    header: '年龄',
    size: 64,
    enableSorting: true,
    cell: (info) => (
      <span className="font-mono text-12 tabular-nums text-text-primary">
        {info.getValue() ?? '—'}
      </span>
    ),
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor((row) => row.nation.label, {
    id: 'nation',
    header: '国籍',
    size: 112,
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
    size: 172,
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
    size: 116,
    enableSorting: true,
    cell: (info) => {
      const position = info.row.original.position;
      return (
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 rounded-chip border border-line-subtle bg-surface-2 px-1.5 py-0.5 font-mono text-10 font-bold text-text-secondary">
            {position.primary ?? '—'}
          </span>
          <span className="truncate text-11 text-text-muted">
            {positionGroupLabel(position.group)}
          </span>
        </div>
      );
    },
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor((row) => row.ability.ca, {
    id: 'ca',
    header: 'CA',
    size: 72,
    enableSorting: true,
    cell: (info) => {
      const { ca, status } = info.row.original.ability;
      return (
        <div className="flex items-center gap-1.5">
          <span className={`font-mono text-13 font-semibold tabular-nums ${abilityTone(status, 'ca')}`}>
            {ca ?? '—'}
          </span>
          {status !== 'verified' ? <StatusDot status={status} /> : null}
        </div>
      );
    },
  }) as ColumnDef<PlayerListItem, never>,
  columnHelper.accessor((row) => row.ability.pa, {
    id: 'pa',
    header: 'PA',
    size: 72,
    enableSorting: true,
    cell: (info) => {
      const { pa, status } = info.row.original.ability;
      return (
        <div className="flex items-center gap-1.5">
          <span className={`font-mono text-13 font-semibold tabular-nums ${abilityTone(status, 'pa')}`}>
            {pa ?? '—'}
          </span>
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
    estimateSize: () => 54,
    overscan: 12,
  });

  const pageCount = result?.page_count ?? 0;
  const total = result?.total ?? 0;
  const sortFirst = sorting[0];
  const sortSummary = sortFirst
    ? `按${SORT_LABELS[sortFirst.id] ?? sortFirst.id}${sortFirst.desc ? '从高到低' : '从低到高'}`
    : '按姓名排序';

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
    <div className="space-y-5">
      <PageHeader
        eyebrow="球员库 · Squad list"
        title="球员库"
        description="从当前存档中检索球员。点击任意一行查看完整档案；返回时会保留筛选、排序、分页与列设置。"
        actions={
          <>
            <div className="flex items-center gap-1 rounded-control border border-line-subtle bg-surface-1 p-1">
              <span className="pl-2 pr-1 text-11 text-text-muted">导出</span>
              <button
                type="button"
                className="btn btn-ghost h-8 px-2.5 text-11"
                onClick={() => handleExport('csv')}
                disabled={exporting !== null || importStatus !== 'ready'}
                data-testid="export-csv"
              >
                {exporting === 'csv' ? <Spinner size={14} /> : <DownloadIcon size={14} />}
                CSV
              </button>
              <button
                type="button"
                className="btn btn-ghost h-8 px-2.5 text-11"
                onClick={() => handleExport('xlsx')}
                disabled={exporting !== null || importStatus !== 'ready'}
                data-testid="export-xlsx"
              >
                {exporting === 'xlsx' ? <Spinner size={14} /> : <DownloadIcon size={14} />}
                XLSX
              </button>
            </div>
            <button
              type="button"
              className={`btn h-10 px-3.5 ${filtersOpen ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
            >
              <SlidersIcon size={15} />
              筛选{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ''}
              <ChevronDownIcon
                size={14}
                className={`transition-transform ${filtersOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </>
        }
      />

      {importStatus === 'running' ? (
        <Notice tone="warn" title="导入尚未完成">
          当前导入仍在运行，球员库可能暂时为空。完成后刷新即可查询。
        </Notice>
      ) : importStatus === 'failed' ? (
        <Notice tone="danger" title="该导入失败">
          请切换到就绪的导入，或在“导入存档”页面重新导入。
        </Notice>
      ) : null}

      {filtersOpen ? (
        <section className="card p-5" data-testid="filter-panel" aria-label="筛选条件">
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <label className="label" htmlFor="player-query">
                关键词
              </label>
              <div className="relative">
                <SearchIcon
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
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
            <div className="lg:col-span-4">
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
            <div className="lg:col-span-3">
              <label className="label" htmlFor="nation-filter">
                国籍
              </label>
              <input
                id="nation-filter"
                className={`input ${nationPlaceholderValid ? '' : 'border-danger'}`}
                placeholder="英格兰 或 #170"
                value={draft.nation}
                onChange={(event) => updateDraft('nation', event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') applyFilters();
                }}
                data-testid="nation-filter"
              />
              <div className="mt-1.5 text-10 leading-4 text-text-muted">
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

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div>
              <label className="label" htmlFor="age-min">
                年龄范围
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="age-min"
                  className="input"
                  inputMode="numeric"
                  placeholder="不限"
                  aria-label="年龄最小值"
                  value={draft.ageMin}
                  onChange={(event) => updateDraft('ageMin', event.target.value)}
                  data-testid="age-min"
                />
                <span className="shrink-0 text-text-muted">–</span>
                <input
                  id="age-max"
                  className="input"
                  inputMode="numeric"
                  placeholder="不限"
                  aria-label="年龄最大值"
                  value={draft.ageMax}
                  onChange={(event) => updateDraft('ageMax', event.target.value)}
                  data-testid="age-max"
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="ca-min">
                CA 范围（0–200）
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="ca-min"
                  className="input"
                  inputMode="numeric"
                  placeholder="最低"
                  aria-label="CA 最小值"
                  value={draft.caMin}
                  onChange={(event) => updateDraft('caMin', event.target.value)}
                  data-testid="ca-min"
                />
                <span className="shrink-0 text-text-muted">–</span>
                <input
                  id="ca-max"
                  className="input"
                  inputMode="numeric"
                  placeholder="最高"
                  aria-label="CA 最大值"
                  value={draft.caMax}
                  onChange={(event) => updateDraft('caMax', event.target.value)}
                  data-testid="ca-max"
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="pa-min">
                PA 范围（0–200）
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="pa-min"
                  className="input"
                  inputMode="numeric"
                  placeholder="最低"
                  aria-label="PA 最小值"
                  value={draft.paMin}
                  onChange={(event) => updateDraft('paMin', event.target.value)}
                  data-testid="pa-min"
                />
                <span className="shrink-0 text-text-muted">–</span>
                <input
                  id="pa-max"
                  className="input"
                  inputMode="numeric"
                  placeholder="最高"
                  aria-label="PA 最大值"
                  value={draft.paMax}
                  onChange={(event) => updateDraft('paMax', event.target.value)}
                  data-testid="pa-max"
                />
              </div>
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-2 flex flex-wrap items-baseline gap-2">
              <span className="text-11 font-semibold text-text-secondary">位置（可多选）</span>
              <span className="text-10 text-text-muted">选中多个位置时，匹配其中任意一个即可</span>
            </div>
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
                    <span className="font-mono font-bold">{code}</span>
                    <span className="text-10 font-medium opacity-80">{POSITION_LABELS[code]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {formError ? (
            <div className="mt-3 rounded-control border border-danger/30 bg-danger/[0.07] px-3 py-2 text-12 text-danger" role="alert">
              {formError}
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
            <div className="text-11 leading-5 text-text-muted">
              已应用条件：
              {activeFilterCount === 0 ? (
                <span className="font-medium text-text-secondary">全部球员</span>
              ) : (
                <span className="font-medium text-text-secondary">
                  {[
                    applied.query ? `关键词「${applied.query}」` : '',
                    applied.positions?.length ? `位置 ${applied.positions.join('/')}` : '',
                    applied.nationLabel ? `国籍「${applied.nationLabel}」` : '',
                    applied.clubName ? `俱乐部「${applied.clubName}」` : '',
                    applied.ageMin !== undefined || applied.ageMax !== undefined ? '年龄范围' : '',
                    applied.caMin !== undefined || applied.caMax !== undefined ? 'CA 范围' : '',
                    applied.paMin !== undefined || applied.paMax !== undefined ? 'PA 范围' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost" onClick={resetFilters} data-testid="reset-filters">
                重置
              </button>
              <button
                type="button"
                className="btn btn-primary min-w-[104px]"
                onClick={applyFilters}
                data-testid="apply-filters"
              >
                应用筛选
              </button>
            </div>
          </div>
        </section>
      ) : null}

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-15 font-semibold text-text-primary">球员列表</h2>
              <span className="chip font-mono">{formatNumber(total)} 人</span>
              <span className="text-11 text-text-muted">{sortSummary}</span>
              {loading ? <Spinner size={14} className="text-accent" /> : null}
            </div>
            <div className="mt-1 text-11 text-text-muted" data-testid="pager-label">
              {result
                ? `第 ${result.page} / ${Math.max(result.page_count, 1)} 页 · 每页 ${result.page_size} · 查询 ${result.elapsed_ms.toFixed(1)} ms`
                : '等待查询'}
              {result?.warnings.length ? ` · ${result.warnings.join('；')}` : ''}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <details className="relative">
              <summary className="btn btn-ghost h-9 list-none px-3 text-11 [&::-webkit-details-marker]:hidden">
                <ColumnsIcon size={14} />
                列
              </summary>
              <div className="card absolute right-0 z-30 mt-2 w-48 p-2 shadow-pop">
                {table.getAllLeafColumns().map((column) => (
                  <label
                    key={column.id}
                    className="flex cursor-pointer items-center gap-2 rounded-control px-2.5 py-2 text-12 text-text-primary hover:bg-surface-2"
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
              className="btn btn-ghost h-9 w-9 px-0"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={loading}
              title="刷新球员列表"
              aria-label="刷新球员列表"
            >
              <RefreshIcon size={15} />
            </button>
            <select
              className="select h-9 w-[116px] text-11"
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
          <div className="p-5">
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
              style={{
                height:
                  tableRows.length > 0
                    ? Math.min(600, Math.max(240, headerHeight + tableRows.length * 54 + 4))
                    : 'min(55vh, 520px)',
              }}
              data-testid="player-table"
            >
              <div style={{ minWidth }}>
                <div
                  ref={headerRef}
                  className="sticky top-0 z-20 grid border-b border-line-subtle bg-sticky/95 backdrop-blur"
                  style={{ gridTemplateColumns: gridTemplate }}
                >
                  {table.getHeaderGroups().map((headerGroup) =>
                    headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sorted = header.column.getIsSorted();
                      return (
                        <div
                          key={header.id}
                          className={`flex items-center gap-1 px-3 py-3 text-10 font-semibold uppercase tracking-[0.08em] ${
                            sorted ? 'text-accent' : 'text-text-muted'
                          }`}
                        >
                          {canSort ? (
                            <button
                              type="button"
                              className="flex items-center gap-1 transition-colors hover:text-text-primary"
                              onClick={header.column.getToggleSortingHandler()}
                              data-testid={`sort-${header.column.id}`}
                            >
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              <span className="text-10">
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
                        className="absolute left-0 top-0 grid w-full cursor-pointer items-center border-b border-line-subtle/70 text-text-primary transition-colors hover:bg-accent/[0.055] focus:bg-accent/[0.07] focus:outline-none"
                        style={{
                          height: virtualRow.size,
                          transform: `translateY(${headerHeight + virtualRow.start}px)`,
                          gridTemplateColumns: gridTemplate,
                        }}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <div key={cell.id} className="min-w-0 overflow-hidden px-3 py-2.5">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>

              {!loading && tableRows.length === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center bg-sticky/90 p-5">
                  <EmptyState
                    testId="database-empty"
                    icon={<SearchIcon size={22} />}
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
                  rows={8}
                  label="正在查询球员…"
                  testId="database-loading"
                  className="absolute inset-0 bg-sticky/90 p-4"
                />
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle px-5 py-3.5">
              <div className="flex items-center gap-1.5 text-11 text-text-muted">
                <InfoIcon size={13} />
                点击任意一行打开球员档案 · 每项数据独立标记质量状态
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-11 tabular-nums text-text-secondary">
                  第 {page} / {Math.max(pageCount, 1)} 页
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="btn btn-secondary h-9 w-9 px-0"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    aria-label="上一页"
                    data-testid="pager-prev"
                  >
                    <ChevronLeftIcon size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary h-9 w-9 px-0"
                    disabled={page >= pageCount || loading || pageCount === 0}
                    onClick={() => setPage((current) => current + 1)}
                    aria-label="下一页"
                    data-testid="pager-next"
                  >
                    <ChevronRightIcon size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-11 text-text-muted">
        <span className="inline-flex items-center gap-1.5">
          <StatusBadge status="verified" compact /> 有验证来源，可放心参考
        </span>
        <span className="inline-flex items-center gap-1.5">
          <StatusBadge status="unconfirmed" compact /> 值已解析，但尚未核实
        </span>
        <span className="inline-flex items-center gap-1.5">
          <StatusBadge status="missing" compact /> 无可用值，不显示为 0
        </span>
      </div>
    </div>
  );
}
