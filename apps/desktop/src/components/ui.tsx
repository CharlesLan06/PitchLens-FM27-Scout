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
  InfoIcon,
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
    'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-chip border px-2 py-0.5 text-10 font-semibold leading-4';
  const tone = {
    verified:
      'border-[color-mix(in_srgb,var(--color-status-verified)_38%,transparent)] bg-[color-mix(in_srgb,var(--color-status-verified)_9%,transparent)] text-[var(--color-status-verified)]',
    unconfirmed:
      'border-dashed border-[color-mix(in_srgb,var(--color-status-unconfirmed)_55%,transparent)] bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--color-status-unconfirmed)_14%,transparent)_0_4px,transparent_4px_8px)] text-[var(--color-status-unconfirmed)]',
    missing:
      'border-[color-mix(in_srgb,var(--color-status-missing)_40%,transparent)] bg-transparent text-[var(--color-status-missing)]',
    not_applicable: 'border-line-subtle bg-transparent text-text-muted',
  }[status];
  return `${base} ${tone} status-${status}`;
}

export function StatusDot({ status, className = '' }: { status: FieldStatus; className?: string }) {
  const meta = STATUS_META[status];
  const shape = STATUS_SHAPE[status];
  const line = STATUS_LINE[status];

  let dotClass = 'h-2 w-2 shrink-0 rounded-full';
  if (line === 'dashed') dotClass += ' border-2 border-dashed';
  const fill = {
    verified: 'bg-[var(--color-status-verified)]',
    unconfirmed: 'bg-transparent border-[var(--color-status-unconfirmed)]',
    missing: 'bg-transparent border-[var(--color-status-missing)]',
    not_applicable: 'bg-transparent border-text-muted',
  }[status];
  if (shape === 'slash') {
    dotClass = 'h-2.5 w-1.5 shrink-0 border-r border-text-muted';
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
    mark = <span className="h-1.5 w-1.5 rounded-full bg-current" />;
  } else if (shape === 'dashed-dot') {
    mark = <span className="h-1.5 w-1.5 rounded-full border border-dashed border-current" />;
  } else if (shape === 'hollow') {
    mark = <span className="h-1.5 w-1.5 rounded-full border border-current" />;
  } else {
    // slash — render as a small diagonal divider.
    mark = (
      <span
        className="h-1.5 w-1.5 flex items-center justify-center"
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
      <span
        className={`inline-flex items-center gap-2 text-text-muted ${className}`}
        data-status="not_applicable"
      >
        <span className="font-mono text-12">N/A</span>
        <span
          className="h-1.5 w-1.5 flex items-center justify-center"
          style={{ borderRight: '1px solid currentColor' }}
        />
        <span className="text-10">{meta.short}</span>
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
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-chip border border-line-subtle bg-surface-2 px-1.5 py-0.5 text-10 leading-4 text-text-secondary ${className}`}
      title={text}
      data-testid="verification-source"
      data-source={source}
      data-inherited-from={field.inherited_from_build ?? undefined}
    >
      <span aria-hidden="true" className="text-text-muted">
        ◇
      </span>
      {short}
      {source === 'inherited_build' && field.inherited_from_build
        ? ` · ${field.inherited_from_build}`
        : ''}
    </span>
  );
}

// ============================================================================
// Page header — shared reading rhythm for all top-level pages.
// ============================================================================

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  testId,
  titleId,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  testId?: string;
  titleId?: string;
}) {
  return (
    <header
      className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4"
      data-testid={testId}
    >
      <div className="min-w-0 max-w-3xl">
        {eyebrow ? <div className="eyebrow mb-2">{eyebrow}</div> : null}
        <h1
          id={titleId}
          className="text-24 font-bold leading-tight tracking-tight text-text-primary"
        >
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-12 leading-6 text-text-secondary">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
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
    'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-control border font-semibold text-12 whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-accent border-accent text-text-inverse hover:bg-accent-hover hover:border-accent-hover',
    secondary:
      'bg-surface-2 border-line-subtle text-text-primary hover:bg-row-hover hover:border-line-strong',
    ghost: 'bg-transparent border-transparent text-text-secondary hover:bg-surface-2 hover:text-text-primary',
    danger: 'bg-danger border-danger text-danger-ink hover:opacity-90',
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
  return <input className={`input ${className}`} {...props} />;
}

export function Select({
  className = '',
  ...props
}: { className?: string } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`select ${className}`} {...props} />;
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
    subtle: 'border-line-subtle bg-surface-2 text-text-secondary',
    accent: 'border-accent/30 bg-accent-subtle text-accent',
    danger: 'border-danger/25 bg-danger/[0.08] text-danger',
  }[variant];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-chip border px-2.5 py-0.5 text-10 font-semibold ${tones} ${className}`}
      data-testid={testId}
    >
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
      <div className="eyebrow">{label}</div>
      <div
        className={`mt-1.5 font-mono text-20 font-semibold tracking-tight tabular-nums ${
          accent ? 'text-accent' : 'text-text-primary'
        }`}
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
  const tones: Record<AlertTone, { box: string; icon: string }> = {
    info: { box: 'border-info/25 bg-info/[0.06]', icon: 'text-info' },
    warn: { box: 'border-warning/30 bg-warning/[0.07]', icon: 'text-warning' },
    danger: { box: 'border-danger/30 bg-danger/[0.07]', icon: 'text-danger' },
    success: { box: 'border-accent/30 bg-accent/[0.07]', icon: 'text-accent' },
  };
  const icons: Record<AlertTone, ReactNode> = {
    info: <InfoIcon size={17} />,
    warn: <AlertIcon size={17} />,
    danger: <AlertIcon size={17} />,
    success: <CheckIcon size={17} />,
  };
  const palette = tones[tone];
  return (
    <div
      className={`fade-in flex items-start gap-3 rounded-panel border px-4 py-3.5 ${palette.box}`}
      role="status"
      data-testid={testId}
    >
      <div className={`mt-0.5 shrink-0 ${palette.icon}`}>{icons[tone]}</div>
      <div className="min-w-0 flex-1 text-12 leading-6 text-text-secondary">
        {title ? <div className="mb-0.5 text-13 font-semibold text-text-primary">{title}</div> : null}
        <div>{children}</div>
      </div>
      {action}
      {onDismiss ? (
        <button
          type="button"
          className="rounded-control p-1 text-text-muted transition-colors hover:bg-surface-2 hover:text-text-primary"
          onClick={onDismiss}
          aria-label="关闭提示"
        >
          <CloseIcon size={14} />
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
      className="flex flex-col items-center justify-center gap-3 rounded-panel border border-dashed border-line-subtle bg-surface-1/60 px-6 py-14 text-center"
      data-testid={testId ?? 'empty-state'}
    >
      {icon ? (
        <div className="flex h-12 w-12 items-center justify-center rounded-panel border border-line-subtle bg-surface-1 text-text-muted">
          {icon}
        </div>
      ) : null}
      <div className="text-15 font-semibold text-text-primary">{title}</div>
      {description ? (
        <div className="max-w-md text-12 leading-6 text-text-secondary">{description}</div>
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
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="text-15 font-semibold tracking-tight text-text-primary">{title}</h2>
        {subtitle ? <p className="mt-1 text-11 leading-5 text-text-muted">{subtitle}</p> : null}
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
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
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
      className={`flex items-start gap-3 rounded-panel border border-danger/30 bg-danger/[0.06] ${
        compact ? 'p-3.5' : 'p-5'
      }`}
      role="alert"
      data-testid={testId ?? 'error-panel'}
      data-error-summary={summary}
    >
      <div className="mt-0.5 rounded-control bg-danger/10 p-1.5 text-danger">
        <AlertIcon size={17} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-13 font-semibold text-danger">{title}</div>
        <div className="mt-1 whitespace-pre-wrap break-words text-12 leading-6 text-text-primary">
          {summary}
        </div>
        <div className="mt-2 text-10 leading-4 text-text-muted">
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
          <Spinner size={15} />
          {label}
        </div>
      ) : null}

      {variant === 'cards' ? (
        <div className="space-y-3">
          <div className="skeleton h-[56px] w-full" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: count }).map((_, index) => (
              <div key={index} className="skeleton h-[112px] w-full" />
            ))}
          </div>
        </div>
      ) : null}

      {variant === 'table' ? (
        <div className="space-y-1.5">
          {Array.from({ length: count }).map((_, index) => (
            <div key={index} className="skeleton h-11 w-full" />
          ))}
        </div>
      ) : null}

      {variant === 'detail' ? (
        <div className="space-y-4">
          <div className="skeleton h-36 w-full" />
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="skeleton h-80 w-full" />
            <div className="skeleton h-80 w-full" />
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
      <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-[380px] max-w-[calc(100vw-32px)] flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`fade-in pointer-events-auto flex items-start gap-3 rounded-panel border bg-surface-1 p-3.5 text-text-primary shadow-pop ${
              toast.tone === 'success'
                ? 'border-accent/30'
                : toast.tone === 'error'
                  ? 'border-danger/35'
                  : 'border-info/30'
            }`}
          >
            <div
              className={`mt-0.5 shrink-0 ${
                toast.tone === 'success'
                  ? 'text-accent'
                  : toast.tone === 'error'
                    ? 'text-danger'
                    : 'text-info'
              }`}
            >
              {toast.tone === 'success' ? (
                <CheckIcon size={16} />
              ) : toast.tone === 'error' ? (
                <AlertIcon size={16} />
              ) : (
                <InfoIcon size={16} />
              )}
            </div>
            <div className="flex-1 whitespace-pre-wrap break-words text-12 leading-5">{toast.message}</div>
            <button
              type="button"
              className="rounded-control p-0.5 text-text-muted hover:text-text-primary"
              onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
              aria-label="关闭提示"
            >
              <CloseIcon size={14} />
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
        className="grid gap-1 rounded-control border border-line-subtle bg-surface-2/60 px-3.5 py-3 text-left sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-4"
        data-testid={testId}
      >
        <span className="text-11 font-semibold text-text-secondary">{label}</span>
        {value !== undefined ? (
          <span className="break-words font-mono text-11 leading-5 text-text-primary" title={value}>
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
      className={`flex w-full items-center justify-between gap-2 rounded-control border px-3.5 py-3 text-left text-12 transition-colors disabled:opacity-40 ${
        checked
          ? 'border-accent bg-accent-subtle text-accent hover:bg-accent/[0.16]'
          : 'border-line-subtle bg-surface-1 text-text-secondary hover:border-line-strong hover:bg-surface-2 hover:text-text-primary'
      }`}
    >
      <span className="truncate text-12 font-semibold text-text-primary">{label}</span>
      {children ??
        (value !== undefined ? (
          <span className="font-mono text-11 text-text-muted" title={value}>
            {value}
          </span>
        ) : null)}
      {checked ? <CheckIcon size={14} className="shrink-0 text-accent" /> : null}
    </button>
  );
}
