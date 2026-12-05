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
    <section className="card" data-testid="compare-weight-editor">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-2">
          <SlidersIcon size={14} className="text-muted" />
          <h2 className="text-[12px] font-semibold text-ink">属性权重</h2>
          <span
            className={`chip px-1.5 py-0.5 text-[10px] ${custom ? 'text-amber-200' : 'text-muted'}`}
            data-testid="compare-weight-state"
          >
            {custom ? '自定义' : '等权（默认）'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="btn btn-ghost h-7 px-2 text-[11px]"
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
            className="btn btn-ghost h-7 px-2 text-[11px]"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            data-testid="compare-weight-toggle"
          >
            <ChevronDownIcon size={13} className={open ? 'rotate-180 transition' : 'transition'} />
            逐项
          </button>
        </div>
      </div>

      <div className="grid gap-2 px-4 py-3 sm:grid-cols-2 lg:grid-cols-5">
        {ATTRIBUTE_GROUPS.map((group) => {
          const firstField = group.fields[0];
          return (
            <label key={group.id} className="flex flex-col gap-1">
              <span className="flex items-center justify-between text-[10px] text-muted">
                <span className="font-semibold text-ink">{group.label}</span>
                <span className="font-mono">{groupWeightSummary(weights, group.id)}</span>
              </span>
              <input
                type="number"
                className="input h-8 w-full font-mono text-[11px]"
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
        <div className="grid gap-3 border-t border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
          {ATTRIBUTE_GROUPS.map((group) => (
            <div key={group.id}>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">
                {group.label}
              </div>
              <div className="grid gap-1">
                {group.fields.map((field) => (
                  <label key={field} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] text-muted">{attributeLabel(field)}</span>
                    <input
                      type="number"
                      className="input h-6 w-16 font-mono text-[10px]"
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
      ) : null}

      <p className="border-t border-line px-4 py-2 text-[10px] leading-4 text-faint">
        权重只作为 <span className="font-mono">player:compare</span> 的输入，加权总分与角色评分均由后端计算；
        缺失属性不参与任何加权。
      </p>
    </section>
  );
}
