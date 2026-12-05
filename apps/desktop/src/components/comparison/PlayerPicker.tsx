import { useEffect, useMemo, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api';
import { useDebouncedValue } from '../ui';
import { CloseIcon, SearchIcon } from '../icons';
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
    <section className="card flex h-full min-h-0 flex-col" data-testid="compare-picker">
      <div className="border-b border-line px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[12px] font-semibold text-ink">添加球员</h2>
          <span className="chip font-mono text-[10px] text-muted" data-testid="compare-picker-count">
            {selectedUids.length}/{maxPlayers} 已选
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-5 text-muted">
          {replacingLabel
            ? `正在替换「${replacingLabel}」：选择一名新球员完成替换。`
            : `搜索球员库后加入对比，最多 ${maxPlayers} 名。`}
        </p>
        <div className="relative mt-2">
          <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
          <input
            className="input h-9 w-full pl-8 pr-8"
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
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint hover:text-ink"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
            >
              <CloseIcon />
            </button>
          ) : null}
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-faint">
          <span data-testid="compare-search-total">
            {loading ? '搜索中…' : `命中 ${total} 名`}
          </span>
          {atCapacity ? <span className="text-amber-300">已达 {maxPlayers} 人上限</span> : null}
        </div>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {error ? (
          <div className="px-2 py-3 text-[11px] text-rose-300" data-testid="compare-search-error">
            {error}
          </div>
        ) : null}
        {!error && !loading && items.length === 0 ? (
          <div className="px-2 py-6 text-center text-[11px] text-muted">没有匹配的球员。</div>
        ) : null}
        <ul className="space-y-1">
          {items.map((item) => {
            const isSelected = selected.has(item.player_uid);
            const blocked = isSelected || atCapacity;
            return (
              <li key={item.player_uid}>
                <div
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${
                    isSelected
                      ? 'border-emerald-400/20 bg-emerald-400/[0.06]'
                      : 'border-transparent hover:border-line hover:bg-surface-2'
                  }`}
                  data-testid={`compare-search-result-${item.player_uid}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold text-ink">
                      {item.name ?? `#${item.player_uid}`}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-muted">
                      {[
                        item.position.primary ?? '—',
                        item.club.name ?? '无俱乐部',
                        item.nation.label,
                        item.age !== null ? `${item.age} 岁` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-[10px] text-muted">
                    <div>
                      CA {item.ability.ca ?? '—'} / PA {item.ability.pa ?? '—'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost h-7 shrink-0 px-2 text-[11px]"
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
