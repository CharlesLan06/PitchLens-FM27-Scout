import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { FieldStatus, FieldValue as FieldValueType } from '@shared/types';
import { STATUS_META } from '@shared/labels';
import { sanitizeErrorMessage } from '../lib/errors';
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon } from './icons';

const STATUS_CLASS: Record<FieldStatus, string> = {
  verified: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
  unconfirmed: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
  missing: 'border-rose-400/20 bg-rose-400/10 text-rose-300',
  not_applicable: 'border-slate-500/25 bg-slate-500/10 text-slate-300',
};

const DOT_CLASS: Record<FieldStatus, string> = {
  verified: 'bg-emerald-400',
  unconfirmed: 'bg-amber-400',
  missing: 'bg-rose-400',
  not_applicable: 'bg-slate-500',
};

export function StatusDot({ status, className = '' }: { status: FieldStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASS[status]} ${className}`}
      title={meta.description}
      aria-label={meta.label}
    />
  );
}

export function StatusBadge({
  status,
  note,
  compact = false,
}: {
  status: FieldStatus;
  note?: string | null;
  compact?: boolean;
}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-10 font-semibold leading-4 ${STATUS_CLASS[status]}`}
      title={note ? `${meta.description}\n${note}` : meta.description}
      data-status={status}
    >
      <span className={`h-1 w-1 rounded-full ${DOT_CLASS[status]}`} />
      {compact ? meta.short : meta.label}
    </span>
  );
}

export function FieldValue({
  field,
  format,
  className = '',
}: {
  field: FieldValueType;
  format?: (value: unknown) => string;
  className?: string;
}) {
  if (field.status === 'not_applicable') {
    return (
      <span className={`inline-flex items-center gap-2 text-slate-400 ${className}`}>
        <span className="font-mono text-12">N/A</span>
        <StatusDot status="not_applicable" />
      </span>
    );
  }
  if (field.status === 'missing' || field.value === null || field.value === undefined) {
    return (
      <span className={`inline-flex items-center gap-2 text-slate-500 ${className}`}>
        <span className="font-mono text-12">—</span>
        {field.status === 'missing' ? <StatusDot status="missing" /> : null}
      </span>
    );
  }
  const text = format ? format(field.value) : String(field.value);
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span>{text}</span>
      {field.status !== 'verified' ? <StatusDot status={field.status} /> : null}
    </span>
  );
}

export function Spinner({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      className={`animate-spin ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-label="加载中"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.6" opacity="0.18" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ErrorPanel({
  title = '加载失败',
  message,
  onRetry,
  compact = false,
  testId,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  compact?: boolean;
  testId?: string;
}) {
  const { summary, technical } = useMemo(() => sanitizeErrorMessage(message), [message]);

  useEffect(() => {
    if (technical) console.error('[pitchlens] %s: %s', title, technical);
  }, [technical, title]);

  return (
    <div
      className={`flex items-start gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] text-rose-100 ${
        compact ? 'p-3' : 'p-4'
      }`}
      role="alert"
      data-testid={testId ?? 'error-panel'}
      data-error-summary={summary}
    >
      <div className="mt-0.5 rounded-lg bg-rose-400/10 p-1.5 text-rose-300">
        <AlertIcon size={16} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-13 font-semibold text-rose-200">{title}</div>
        <div className="mt-1 whitespace-pre-wrap break-words text-12 leading-5 text-rose-200/80">
          {summary}
        </div>
        <div className="mt-2 text-11 text-rose-200/55">详细堆栈不会展示给用户，已写入日志与 stderr。</div>
        {onRetry ? (
          <button type="button" className="btn mt-3" onClick={onRetry}>
            重试
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  testId,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  testId?: string;
}) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center"
      data-testid={testId ?? 'empty-state'}
    >
      {icon ? (
        <div className="rounded-2xl border border-line bg-surface-2 p-3 text-muted">{icon}</div>
      ) : null}
      <div className="text-14 font-semibold text-ink">{title}</div>
      {description ? (
        <div className="max-w-md text-12 leading-5 text-muted">{description}</div>
      ) : null}
      {action}
    </div>
  );
}

type SkeletonVariant = 'cards' | 'table' | 'detail' | 'inline';

/**
 * One skeleton implementation for every page. Each variant answers "what shape
 * is coming", so switching pages never changes the loading language.
 */
export function PageLoading({
  variant = 'inline',
  label = '正在加载…',
  rows,
  testId,
  className = '',
}: {
  variant?: SkeletonVariant;
  label?: string;
  rows?: number;
  testId?: string;
  className?: string;
}) {
  const id = testId ?? 'page-loading';
  const count = rows ?? (variant === 'table' ? 9 : variant === 'cards' ? 3 : 2);

  return (
    <div className={className} data-testid={id} role="status" aria-label={label} aria-live="polite">
      {variant === 'inline' ? (
        <div className="flex items-center gap-2 px-1 py-3 text-12 text-muted">
          <Spinner size={14} />
          {label}
        </div>
      ) : null}

      {variant === 'cards' ? (
        <div className="space-y-2.5">
          <div className="skeleton h-[54px] w-full" />
          <div className="grid gap-2.5 sm:grid-cols-2">
            {Array.from({ length: count }).map((_, index) => (
              <div key={index} className="skeleton h-14 w-full" />
            ))}
          </div>
        </div>
      ) : null}

      {variant === 'table' ? (
        <div className="space-y-1">
          {Array.from({ length: count }).map((_, index) => (
            <div key={index} className="skeleton h-10 w-full" />
          ))}
        </div>
      ) : null}

      {variant === 'detail' ? (
        <div className="space-y-3">
          <div className="skeleton h-24 w-full" />
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="skeleton h-72 w-full" />
            <div className="skeleton h-72 w-full" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Metric({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="card-flat px-4 py-3">
      <div className="text-10 font-semibold uppercase tracking-[0.12em] text-faint">{label}</div>
      <div
        className={`mt-1.5 font-mono text-20 font-semibold tracking-tight ${
          accent ? 'text-emerald-300' : 'text-ink'
        }`}
      >
        {value}
      </div>
      {hint ? <div className="mt-0.5 text-11 text-muted">{hint}</div> : null}
    </div>
  );
}

export function Notice({
  tone = 'info',
  title,
  children,
  action,
}: {
  tone?: 'info' | 'warn' | 'danger' | 'success';
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const tones = {
    info: 'border-sky-400/20 bg-sky-400/[0.06] text-sky-100',
    warn: 'border-amber-400/25 bg-amber-400/[0.07] text-amber-100',
    danger: 'border-rose-400/25 bg-rose-400/[0.07] text-rose-100',
    success: 'border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-100',
  } as const;
  const icons = {
    info: <InfoIcon size={15} />,
    warn: <AlertIcon size={15} />,
    danger: <AlertIcon size={15} />,
    success: <CheckIcon size={15} />,
  } as const;
  return (
    <div className={`flex items-start gap-3 rounded-xl border p-3.5 ${tones[tone]}`} role="status">
      <div className="mt-0.5 shrink-0 opacity-80">{icons[tone]}</div>
      <div className="min-w-0 flex-1 text-12 leading-5">
        {title ? <div className="mb-0.5 text-13 font-semibold">{title}</div> : null}
        <div className="opacity-85">{children}</div>
      </div>
      {action}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-15 font-semibold tracking-tight text-ink">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-12 text-muted">{subtitle}</p> : null}
      </div>
      {right}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------

interface ToastItem {
  id: number;
  tone: 'success' | 'error' | 'info';
  message: string;
}

interface ToastContextValue {
  push: (tone: ToastItem['tone'], message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const push = useCallback((tone: ToastItem['tone'], message: string) => {
    counter.current += 1;
    const id = counter.current;
    setToasts((current) => [...current.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 4800);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-[360px] flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto fade-in flex items-start gap-2.5 rounded-xl border p-3 shadow-2xl backdrop-blur ${
              toast.tone === 'success'
                ? 'border-emerald-400/25 bg-toast-success/95 text-emerald-100'
                : toast.tone === 'error'
                  ? 'border-rose-400/25 bg-toast-danger/95 text-rose-100'
                  : 'border-sky-400/20 bg-toast-info/95 text-sky-100'
            }`}
          >
            <div className="mt-0.5">
              {toast.tone === 'success' ? (
                <CheckIcon size={15} />
              ) : toast.tone === 'error' ? (
                <AlertIcon size={15} />
              ) : (
                <InfoIcon size={15} />
              )}
            </div>
            <div className="flex-1 whitespace-pre-wrap text-12 leading-5">{toast.message}</div>
            <button
              type="button"
              className="rounded p-0.5 opacity-60 hover:opacity-100"
              onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
              aria-label="关闭提示"
            >
              <CloseIcon size={13} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside ToastProvider');
  return value;
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function formatFieldDisplay(value: unknown): string {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(1);
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (typeof value === 'string') return value;
  return String(value);
}
