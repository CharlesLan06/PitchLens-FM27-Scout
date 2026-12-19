import { useState } from 'react';
import { ATTRIBUTE_GROUPS, attributeLabel } from '@shared/labels';
import { ChevronDownIcon, SlidersIcon } from '../icons';
import {
  DEFAULT_WEIGHT,
  type WeightMap,
  groupWeightSummary,
  isCustomWeights,
  setGroupWeight,
} from './weights';

function clampWeight(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_WEIGHT;
  return Math.min(5, Math.max(0, Math.round(value * 100) / 100));
}

/**
 * Weight editor. Values are only inputs to `player:compare` — the backend turns
 * them into the weighted score, so the renderer never computes the comparison.
 */
export function WeightEditor({
  weights,
  onChange,
  disabled = false,
}: {
  weights: WeightMap;
  onChange: (next: WeightMap) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const custom = isCustomWeights(weights);

  return (
    <section className="card overflow-hidden" data-testid="compare-weight-editor">
      <div className="border-b border-line-subtle px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <SlidersIcon size={15} className="shrink-0 text-text-muted" />
            <h2 className="whitespace-nowrap text-14 font-semibold text-text-primary">属性权重</h2>
          </div>
          <span
            className={`shrink-0 whitespace-nowrap rounded-chip border px-1.5 py-0.5 text-10 font-semibold ${
              custom
                ? 'border-warning/35 bg-warning/[0.08] text-warning'
                : 'border-line-subtle bg-surface-2 text-text-secondary'
            }`}
            data-testid="compare-weight-state"
          >
            {custom ? '自定义' : '等权（默认）'}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-10 text-text-muted">范围 0–5 · 1 为等权 · 0 为忽略</span>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              className="btn btn-ghost h-7 px-2 text-10"
              onClick={() =>
                onChange(Object.fromEntries(Object.keys(weights).map((key) => [key, DEFAULT_WEIGHT])))
              }
              disabled={disabled || !custom}
              data-testid="compare-weight-reset"
            >
              重置
            </button>
            <button
              type="button"
              className="btn btn-ghost h-7 px-2 text-10"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              data-testid="compare-weight-toggle"
            >
              逐项
              <ChevronDownIcon size={13} className={open ? 'rotate-180 transition' : 'transition'} />
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2 px-4 py-3.5">
        <p className="text-11 leading-5 text-text-muted">
          按组调整五项属性权重（0–5）。1 为等权，值越大越重要；调整后下方「加权综合评分」会重新计算。
        </p>
        {ATTRIBUTE_GROUPS.map((group) => {
          const firstField = group.fields[0];
          const summary = groupWeightSummary(weights, group.id);
          return (
            <label key={group.id} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <span className="text-12 font-medium text-text-primary">{group.label}</span>
                <span className="text-10 text-text-muted">{summary === '混合' ? '混合权重' : `全部 ×${summary}`}</span>
              </span>
              <input
                type="number"
                className="input h-8 w-[68px] shrink-0 px-2 text-center font-mono text-11"
                min={0}
                max={5}
                step={0.25}
                value={firstField ? (weights[firstField] ?? DEFAULT_WEIGHT) : DEFAULT_WEIGHT}
                onChange={(event) =>
                  onChange(setGroupWeight(weights, group.id, clampWeight(Number(event.target.value))))
                }
                disabled={disabled}
                data-testid={`weight-group-${group.id}`}
                aria-label={`${group.label}组权重`}
              />
            </label>
          );
        })}
      </div>

      {open ? (
        <div className="scrollbar-thin max-h-[300px] overflow-y-auto border-t border-line-subtle bg-surface-2/40 px-4 py-3.5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {ATTRIBUTE_GROUPS.map((group) => (
              <div key={group.id}>
                <div className="mb-1.5 text-10 font-bold uppercase tracking-[0.1em] text-text-muted">
                  {group.label}
                </div>
                <div className="grid gap-1.5">
                  {group.fields.map((field) => (
                    <label key={field} className="flex items-center justify-between gap-2">
                      <span className="truncate text-11 text-text-secondary">{attributeLabel(field)}</span>
                      <input
                        type="number"
                        className="input h-7 w-[56px] shrink-0 px-1.5 text-center font-mono text-10"
                        min={0}
                        max={5}
                        step={0.25}
                        value={weights[field] ?? DEFAULT_WEIGHT}
                        onChange={(event) =>
                          onChange({ ...weights, [field]: clampWeight(Number(event.target.value)) })
                        }
                        disabled={disabled}
                        data-testid={`weight-input-${field}`}
                        aria-label={`${attributeLabel(field)}权重`}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <p className="border-t border-line-subtle px-4 py-2.5 text-10 leading-4 text-text-muted">
        缺失属性不参与任何加权；加权结果与覆盖率由后端计算，不会用 0 补齐缺失项。
      </p>
    </section>
  );
}
