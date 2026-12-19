import { useEffect, useMemo, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useDebouncedValue } from '../ui';
import { CloseIcon, SearchIcon } from '../icons';
import { positionLabel } from '@shared/labels';
import type { PlayerListItem } from '@shared/types';

/**
 * Search panel reused by the comparison page. It delegates to `player:search`
 * (same backend path as the player database) and never fabricates rows.
 */
export function PlayerPicker({
  importId,
  selectedUids,
  maxPlayers,
  replacingLabel,
  onPick,
  disabled = false,
}: {
  importId: string;
  selectedUids: number[];
  maxPlayers: number;
  replacingLabel: string | null;
  onPick: (item: PlayerListItem) => void;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 250);
  const [items, setItems] = useState<PlayerListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);

  const atCapacity = selectedUids.length >= maxPlayers && !replacingLabel;

  useEffect(() => {
    if (disabled || atCapacity) return undefined;
    const seq = sequence.current + 1;
    sequence.current = seq;
    setLoading(true);
    setError(null);
    api.player
      .search({
        importId,
        query: debouncedQuery.trim() || undefined,
        page: 1,
        pageSize: 20,
        sortBy: 'ca',
        sortDir: 'desc',
      })
      .then((result) => {
        if (sequence.current !== seq) return;
        setItems(result.items);
        setTotal(result.total);
      })
      .catch((cause) => {
        if (sequence.current !== seq) return;
        setError(errorMessage(cause));
        setItems([]);
        setTotal(0);
      })
      .finally(() => {
        if (sequence.current === seq) setLoading(false);
      });
    return undefined;
  }, [atCapacity, debouncedQuery, disabled, importId]);

  const selected = useMemo(() => new Set(selectedUids), [selectedUids]);

  return (
    <section className="card flex min-h-0 flex-col overflow-hidden" data-testid="compare-picker">
      <div className="border-b border-line-subtle px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-15 font-semibold text-text-primary">添加球员</h2>
          <span
            className="rounded-chip border border-line-subtle bg-surface-2 px-2 py-0.5 font-mono text-10 font-semibold tabular-nums text-text-secondary"
            data-testid="compare-picker-count"
          >
            {selectedUids.length}/{maxPlayers} 已选
          </span>
        </div>
        <p className="mt-1.5 text-11 leading-5 text-text-secondary">
          {replacingLabel
            ? `正在替换「${replacingLabel}」：选择一名新球员完成替换。`
            : `搜索球员库后加入对比，最多 ${maxPlayers} 名。`}
        </p>
        <div className="relative mt-3">
          <SearchIcon
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            className="input h-10 w-full pl-9 pr-9 text-12"
            placeholder="搜索姓名 / 俱乐部 / 国籍"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            data-testid="compare-search-input"
            disabled={disabled || atCapacity}
            aria-label="搜索球员以加入对比"
          />
          {query ? (
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-control p-1 text-text-muted hover:text-text-primary"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
            >
              <CloseIcon size={14} />
            </button>
          ) : null}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-11 text-text-muted">
          <span data-testid="compare-search-total">{loading ? '搜索中…' : `命中 ${total} 名`}</span>
          {atCapacity ? (
            <span className="font-medium text-warning">已达 {maxPlayers} 人上限</span>
          ) : null}
        </div>
      </div>

      <div
        className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-2.5"
        style={{ maxHeight: 340 }}
      >
        {error ? (
          <div className="px-2 py-3 text-11 text-danger" data-testid="compare-search-error">
            {error}
          </div>
        ) : null}
        {!error && !loading && items.length === 0 ? (
          <div className="px-2 py-8 text-center text-12 text-text-muted">没有匹配的球员。</div>
        ) : null}
        <ul className="space-y-1.5">
          {items.map((item) => {
            const isSelected = selected.has(item.player_uid);
            const blocked = isSelected || atCapacity;
            return (
              <li key={item.player_uid}>
                <div
                  className={`flex items-center gap-2 rounded-control border px-2.5 py-2 transition-colors ${
                    isSelected
                      ? 'border-accent/30 bg-accent-subtle'
                      : 'border-line-subtle/70 bg-surface-2/40 hover:border-line-strong hover:bg-surface-2'
                  }`}
                  data-testid={`compare-search-result-${item.player_uid}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-12 font-semibold text-text-primary">
                      {item.name ?? `#${item.player_uid}`}
                    </div>
                    <div className="mt-0.5 truncate text-10 text-text-muted">
                      {[
                        item.position.primary
                          ? `${item.position.primary} ${positionLabel(item.position.primary)}`
                          : '—',
                        item.club.name ?? '无俱乐部',
                        item.nation.label,
                        item.age !== null ? `${item.age} 岁` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-10 leading-4 text-text-secondary">
                    <div>
                      <span className="text-text-muted">CA </span>
                      <span className="font-semibold">{item.ability.ca ?? '—'}</span>
                    </div>
                    <div>
                      <span className="text-text-muted">PA </span>
                      <span className="font-semibold">{item.ability.pa ?? '—'}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`btn h-8 shrink-0 px-2.5 text-11 ${
                      isSelected ? 'btn-ghost' : 'btn-secondary'
                    }`}
                    disabled={blocked || disabled}
                    onClick={() => onPick(item)}
                    data-testid={`compare-add-${item.player_uid}`}
                  >
                    {isSelected ? '已加入' : replacingLabel ? '替换' : '加入'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
