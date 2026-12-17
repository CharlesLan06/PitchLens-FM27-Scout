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
import type {
  FieldProvenance,
  FieldStatus,
  FieldValue as FieldValueType,
} from '@shared/types';
import {
  STATUS_META,
  VERIFICATION_SOURCE_SHORT,
  provenanceText,
} from '@shared/labels';
import { sanitizeErrorMessage } from '../lib/errors';
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  DownloadIcon,
  InfoIcon,
  SlidersIcon,
  SunIcon,
  MoonIcon,
  MonitorIcon,
  SettingsIcon,
} from './icons';

// ============================================================================
// Status semantics — never colour alone.
// Each status carries: a shape (dot/dashed-dot/hollow/slash), a line style
// (solid/dashed), and a label. Colour is reinforcement only.
// ============================================================================

const STATUS_SHAPE: Record<FieldStatus, 'dot' | 'dashed-dot' | 'hollow' | 'slash'> = {
  verified: 'dot',
  unconfirmed: 'dashed-dot',
  missing: 'hollow',
  not_applicable: 'slash',
};

const STATUS_LINE: Record<FieldStatus, 'solid' | 'dashed' | 'none'> = {
  verified: 'solid',
  unconfirmed: 'dashed',
  missing: 'none',
  not_applicable: 'none',
};

export function statusClassName(status: FieldStatus): string {
  const base =
    'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-chip border px-1.5 py-0.5 text-10 font-semibold leading-4';
  const tone = {
    verified: 'border-[color-mix(in_srgb,var(--color-status-verified)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-status-verified)_8%,transparent)] text-[var(--color-status-verified)]',
    unconfirmed: 'border-dashed border-[color-mix(in_srgb,var(--color-status-unconfirmed)_55%,transparent)] bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--color-status-unconfirmed)_14%,transparent)_0_4px,transparent_4px_8px)] text-[var(--color-status-unconfirmed)]',
    missing: 'border-[color-mix(in_srgb,var(--color-status-missing)_35%,transparent)] bg-transparent text-[var(--color-status-missing)]',
    not_applicable: 'border-line-subtle bg-transparent text-text-muted',
  }[status];
  return `${base} ${tone} status-${status}`;
}

export function StatusDot({ status, className = '' }: { status: FieldStatus; className?: string }) {
  const meta = STATUS_META[status];
  const shape = STATUS_SHAPE[status];
  const line = STATUS_LINE[status];

  let dotClass = 'h-1.5 w-1.5 shrink-0 rounded-full';
  if (line === 'dashed') dotClass += ' border-2 border-dashed';
  const fill = {
    verified: 'bg-[var(--color-status-verified)]',
    unconfirmed: 'bg-transparent border-[var(--color-status-unconfirmed)]',
    missing: 'bg-transparent border-[var(--color-status-missing)]',
    not_applicable: 'bg-transparent border-text-muted',
  }[status];
  if (shape === 'slash') {
    dotClass =
      'h-2.5 w-1.5 shrink-0 border-r border-text-muted';
  }

  return (
    <span
      className={`${dotClass} ${fill} ${className}`}
      title={meta.description}
      aria-label={meta.label}
      data-status={status}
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
  const shape = STATUS_SHAPE[status];

  // Icon/mark rendered before the text so the status is decodable without colour.
  let mark: ReactNode;
  if (shape === 'dot') {
    mark = <span className="h-1 w-1 rounded-full bg-current" />;
  } else if (shape === 'dashed-dot') {
    mark = (
      <span className="h-1 w-1 border border-dashed border-current rounded-full" />
    );
  } else if (shape === 'hollow') {
    mark = (
      <span className="h-1 w-1 border border-current rounded-full" />
    );
  } else {
    // slash — render as a small diagonal divider.
    mark = (
      <span
        className="h-1 w-1 flex items-center justify-center"
        style={{ borderRight: '1px solid currentColor' }}
      />
    );
  }

  return (
    <span
      className={statusClassName(status)}
      title={note ? `${meta.description}\n${note}` : meta.description}
      data-status={status}
    >
      {mark}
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
  const meta = STATUS_META[field.status];

  if (field.status === 'not_applicable') {
    return (
      <span className={`inline-flex items-center gap-2 text-text-muted ${className}`} data-status="not_applicable">
        <span className="font-mono text-12">N/A</span>
        <span className="h-1 w-1 flex items-center justify-center" style={{ borderRight: '1px solid currentColor' }} />
        <span className="text-[10px]">{meta.short}</span>
      </span>
    );
  }
  if (field.status === 'missing' || field.value === null || field.value === undefined) {
    return (
      <span className={`inline-flex items-center gap-2 text-text-muted ${className}`} data-status="missing">
        <span className="font-mono text-12">—</span>
        <StatusDot status="missing" />
      </span>
    );
  }
  const text = format ? format(field.value) : String(field.value);
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} data-status={field.status}>
      <span>{text}</span>
      {field.status !== 'verified' ? <StatusDot status={field.status} /> : null}
    </span>
  );
}

/**
 * Text + symbol tag explaining where a verified field's evidence comes from.
 * It never replaces the four-state StatusBadge and is never colour-only.
 */
export function VerificationTag({
  field,
  className = '',
}: {
  field: FieldProvenance & { status: FieldStatus };
  className?: string;
}) {
  const source = field.verification_source;
  if (field.status !== 'verified' || !source) return null;
  const text = provenanceText(field);
  const short = VERIFICATION_SOURCE_SHORT[source] ?? field.verification_label ?? source;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-chip border border-line-subtle bg-surface-1 px-1.5 py-0.5 text-10 leading-4 text-text-secondary ${className}`}
      title={text}
      data-testid="verification-source"
      data-source={source}
      data-inherited-from={field.inherited_from_build ?? undefined}
    >
      <span aria-hidden="true" className="text-text-muted">◇</span>
      {short}
      {source === 'inherited_build' && field.inherited_from_build
        ? ` · ${field.inherited_from_build}`
        : ''}
    </span>
  );
}

// ============================================================================
// Buttons
// ============================================================================

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'primary',
  disabled = false,
  className = '',
  children,
  ...props
}: {
  variant?: ButtonVariant;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const base =
    'inline-flex items-center justify-center gap-8 h-[38px] px-4 rounded-control border font-semibold text-13 whitespace-nowrap transition-colors duration-120 disabled:opacity-55 disabled:cursor-not-allowed';
  const variants: Record<ButtonVariant, string> = {
    primary: `bg-accent border-accent text-text-inverse hover:bg-accent-hover hover:border-accent-hover`,
    secondary: `bg-surface-2 border-line-subtle text-text-primary hover:bg-row-hover hover:border-line-strong`,
    ghost: `bg-transparent border-transparent text-text-secondary hover:bg-surface-2 hover:text-text-primary`,
    danger: `bg-danger border-danger text-danger-ink hover:opacity-90`,
  };
  return (
    <button
      type="button"
      disabled={disabled}
      className={`${base} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

// ============================================================================
// Input / Select
// ============================================================================

export function Input({
  className = '',
  ...props
}: { className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-[38px] rounded-control border border-line-control bg-surface-1 text-text-primary placeholder-text-muted text-13 px-3 outline-none focus:border-accent transition-colors ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = '',
  ...props
}: { className?: string } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`appearance-none h-[38px] rounded-control border border-line-control bg-surface-1 text-text-primary px-3 pr-10 text-13 outline-none focus:border-accent transition-colors bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2224%22 height=%2224%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22currentColor%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22m19 9l-5 5-5-5%22></path></svg>')] bg-[length:5px_5px] bg-[calc(100%_-_12px)_center] bg-no-repeat ${className}`}
      {...props}
    />
  );
}

// ============================================================================
// Badge / Stat
// ============================================================================

export function Badge({
  children,
  variant = 'subtle',
  className = '',
  testId,
}: {
  children?: ReactNode;
  variant?: 'subtle' | 'accent' | 'danger';
  className?: string;
  testId?: string;
}) {
  const tones = {
    subtle: `border-line-subtle bg-surface-1 text-text-muted`,
    accent: `border-accent/30 bg-accent/[0.06] text-accent`,
    danger: `border-danger/20 bg-danger/[0.06] text-danger`,
  }[variant];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-chip border px-2.5 py-0.5 text-10 font-semibold ${tones} ${className}`} data-testid={testId}>
      {children}
    </span>
  );
}

export function Stat({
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
      <div className="text-10 font-semibold uppercase tracking-[0.12em] text-text-muted">{label}</div>
      <div
        className={`mt-1.5 font-mono text-20 font-semibold tracking-tight ${accent ? 'text-accent' : 'text-text-primary'}`}
      >
        {value}
      </div>
      {hint ? <div className="mt-0.5 text-11 text-text-muted">{hint}</div> : null}
    </div>
  );
}

// ============================================================================
// Alert / Banner
// ============================================================================

export type AlertTone = 'info' | 'warn' | 'danger' | 'success';

export function Alert({
  tone = 'info',
  title,
  children,
  action,
  onDismiss,
  testId,
}: {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  testId?: string;
}) {
  const tones: Record<AlertTone, string> = {
    info: 'border-info/20 bg-info/[0.06] text-info',
    warn: 'border-warning/25 bg-warning/[0.07] text-warning',
    danger: 'border-danger/25 bg-danger/[0.07] text-danger',
    success: 'border-accent/25 bg-accent/[0.06] text-accent',
  } as const;
  const icons: Record<AlertTone, ReactNode> = {
    info: <InfoIcon size={15} />,
    warn: <AlertIcon size={15} />,
    danger: <AlertIcon size={15} />,
    success: <CheckIcon size={15} />,
  } as const;
  return (
    <div
      className={`flex items-start gap-3 rounded-panel border p-3.5 ${tones[tone]} fade-in`}
      role="status"
      data-testid={testId}
    >
      <div className="mt-0.5 shrink-0 opacity-80">{icons[tone]}</div>
      <div className="min-w-0 flex-1 text-12 leading-5">
        {title ? <div className="mb-0.5 text-13 font-semibold">{title}</div> : null}
        <div className="opacity-85">{children}</div>
      </div>
      {action}
      {onDismiss ? (
        <button
          type="button"
          className="rounded p-0.5 opacity-60 hover:opacity-100"
          onClick={onDismiss}
          aria-label="关闭提示"
        >
          <CloseIcon size={13} />
        </button>
      ) : null}
    </div>
  );
}

// ============================================================================
// EmptyState
// ============================================================================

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
        <div className="rounded-panel border-line-subtle bg-surface-1 p-3 text-text-muted">{icon}</div>
      ) : null}
      <div className="text-14 font-semibold text-text-primary">{title}</div>
      {description ? (
        <div className="max-w-md text-12 leading-5 text-text-secondary">{description}</div>
      ) : null}
      {action}
    </div>
  );
}

// ============================================================================
// SectionHeader
// ============================================================================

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
        <h2 className="text-15 font-semibold tracking-tight text-text-primary">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-12 text-text-muted">{subtitle}</p> : null}
      </div>
      {right}
    </div>
  );
}

// ============================================================================
// Spinner
// ============================================================================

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

// ============================================================================
// ErrorPanel
// ============================================================================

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
      className={`flex items-start gap-3 rounded-panel border border-danger/25 bg-status-missing/[0.06] text-danger ${
        compact ? 'p-3' : 'p-4'
      }`}
      role="alert"
      data-testid={testId ?? 'error-panel'}
      data-error-summary={summary}
    >
      <div className="mt-0.5 rounded-control bg-danger/[0.10] p-1.5 text-danger">
        <AlertIcon size={16} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-13 font-semibold text-danger">{title}</div>
        <div className="mt-1 whitespace-pre-wrap break-words text-12 leading-5 text-danger">
          {summary}
        </div>
        <div className="mt-2 text-11 text-danger/55">
          详细堆栈不会展示给用户，已写入日志与 stderr。
        </div>
        {onRetry ? (
          <button type="button" className="btn mt-3" onClick={onRetry}>
            重试
          </button>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================================
// PageLoading
// ============================================================================

type SkeletonVariant = 'cards' | 'table' | 'detail' | 'inline';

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
        <div className="flex items-center gap-2 px-1 py-3 text-12 text-text-muted">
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

// ============================================================================
// Metric (kept for backward compat; alias of Stat)
// ============================================================================

export const Metric = Stat;

// ============================================================================
// Notice (kept for backward compat; alias of Alert)
// ============================================================================

export const Notice = Alert;

// ============================================================================
// Toasts
// ============================================================================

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
            className={`pointer-events-auto fade-in flex items-start gap-2.5 rounded-panel border p-3 shadow-pop backdrop-blur ${
              toast.tone === 'success'
                ? 'border-accent/25 bg-surface-1 text-text-primary'
                : toast.tone === 'error'
                  ? 'border-danger/25 bg-surface-1 text-text-primary'
                  : 'border-info/20 bg-surface-1 text-text-primary'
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

// ---------- Settings row (shared by Settings page) ----------

export function SettingsRow({
  value,
  label,
  checked,
  onChange,
  testId,
  role = 'radio',
  children,
}: {
  value?: string;
  label: string;
  checked?: boolean;
  onChange?: () => void;
  testId?: string;
  role?: 'radio' | 'option';
  children?: ReactNode;
}) {
  if (!onChange) {
    return (
      <div
        className="flex w-full items-start justify-between gap-3 rounded-control border border-line-subtle bg-surface-1 px-3 py-2.5 text-left text-11"
        data-testid={testId}
      >
        <span className="shrink-0 text-text-secondary">{label}</span>
        {value !== undefined ? (
          <span className="break-words text-right font-mono text-9 leading-4 text-text-muted" title={value}>
            {value}
          </span>
        ) : null}
      </div>
    );
  }
  return (
    <button
      type="button"
      role={role}
      onClick={onChange}
      aria-checked={checked ?? false}
      data-testid={testId}
      className={`flex w-full items-center justify-between gap-2 rounded-control border px-3 py-2.5 text-left text-11 transition-colors disabled:opacity-40 ${
        checked
          ? 'border-accent bg-accent-subtle text-accent hover:bg-accent/[0.16]'
          : 'border-line-subtle bg-surface-1 text-text-secondary hover:bg-surface-2 hover:text-text-primary hover:border-line-strong'
      }`}
    >
      <span className="truncate text-text-primary">{label}</span>
      {children ?? (value !== undefined ? (
        <span className="font-mono text-9 text-text-muted" title={value}>
          {value}
        </span>
      ) : null)}
      {checked ? (
        <CheckIcon size={13} className="shrink-0 text-accent" />
      ) : null}
    </button>
  );
}
