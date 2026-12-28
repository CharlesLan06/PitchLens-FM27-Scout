import { useEffect, useMemo, useState } from 'react';
import type {
  FieldStatus,
  FieldValue as FieldValueType,
  PlayerDetail,
  QualitySummary,
} from '@shared/types';
import {
  ABILITY_LABELS,
  ATTRIBUTE_GROUPS,
  CONTRACT_KIND_LABELS,
  CONTRACT_LABELS,
  POSITION_FIELD_LABELS,
  SQUAD_STATUS_LABELS,
  STATUS_META,
  VERIFICATION_SOURCE_SHORT,
  attributeLabel,
  contractValueText,
  formatCodedValue,
  formatCompactAmount,
  formatNumber,
  positionGroupLabel,
  positionLabel,
  provenanceText,
} from '@shared/labels';
import { api, errorMessage } from '../lib/api';
import {
  AlertIcon,
  ChevronLeftIcon,
  InfoIcon,
  RefreshIcon,
  TrophyIcon,
} from '../components/icons';
import {
  EmptyState,
  ErrorPanel,
  Notice,
  PageLoading,
  SectionHeader,
  StatusBadge,
  StatusDot,
  VerificationTag,
  formatFieldDisplay,
} from '../components/ui';
import { PositionScoresPanel } from '../components/comparison/PositionScoresPanel';

function formatValue(value: unknown): string {
  if (Array.isArray(value)) return value.length > 0 ? value.join('、') : '—';
  if (value === null || value === undefined) return '—';
  return formatFieldDisplay(value);
}

function fieldText(field: FieldValueType | undefined): string {
  if (!field) return '—';
  if (field.status === 'not_applicable') return 'N/A';
  if (field.status === 'missing' || field.value === null || field.value === undefined) return '—';
  return formatValue(field.value);
}

function contractFieldText(key: string, field: FieldValueType): string {
  const hasValue =
    field.status !== 'missing' &&
    field.status !== 'not_applicable' &&
    field.value !== null &&
    field.value !== undefined;
  if (key === 'value') {
    const special = contractValueText(field);
    if (special !== null) return special;
    if (hasValue && typeof field.value === 'number') {
      return formatCompactAmount(field.value);
    }
    return fieldText(field);
  }
  if (key === 'squad_status' && hasValue) {
    return formatCodedValue(field.value, SQUAD_STATUS_LABELS);
  }
  if (key === 'kind' && hasValue) {
    return formatCodedValue(field.value, CONTRACT_KIND_LABELS);
  }
  return fieldText(field);
}

function humanFieldLabel(path: string): string {
  if (path.startsWith('attributes.')) return attributeLabel(path.slice('attributes.'.length));
  if (path === 'ability.current') return 'CA';
  if (path === 'ability.potential') return 'PA';
  if (path === 'ability.potential_range_code') return '潜力区间代码';
  if (path === 'positions.primary_position') return '主打位置';
  if (path === 'positions.group') return '位置组';
  if (path === 'positions.natural') return '天然位置';
  if (path === 'positions.accomplished') return '熟练位置';
  if (path.startsWith('positions.rating.')) {
    return `位置评分 ${positionLabel(path.slice('positions.rating.'.length))}`;
  }
  if (path.startsWith('contract.')) {
    return CONTRACT_LABELS[path.slice('contract.'.length)] ?? path;
  }
  return path;
}

interface DataQualityView {
  snapshot_status?: FieldStatus;
  counts?: Partial<QualitySummary>;
  nation_name_status?: FieldStatus;
  field_statuses?: Partial<Record<'age' | 'unique_id' | 'club_name', FieldStatus>>;
  identity_fields?: Partial<Record<'age' | 'unique_id' | 'club_name', FieldValueType>>;
}

type AttributeTier = 'elite' | 'good' | 'average' | 'low';

const ATTRIBUTE_TIER_META: { tier: AttributeTier; range: string; label: string; className: string }[] = [
  { tier: 'elite', range: '15–20', label: '优秀', className: 'text-attr-elite' },
  { tier: 'good', range: '10–14', label: '良好', className: 'text-attr-good' },
  { tier: 'average', range: '5–9', label: '一般', className: 'text-attr-average' },
  { tier: 'low', range: '1–4', label: '较低', className: 'text-attr-low' },
];

// 与游戏内 1–20 属性配色一致：≥15 绿、10–14 黄、5–9 白、≤4 灰。
function attributeValueTier(value: unknown): AttributeTier | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value >= 15) return 'elite';
  if (value >= 10) return 'good';
  if (value >= 5) return 'average';
  return 'low';
}

function attributeValueTone(field: FieldValueType | undefined): string {
  if (!field) return 'text-text-muted';
  if (field.status === 'unconfirmed') return 'text-warning';
  if (field.status === 'missing' || field.status === 'not_applicable') return 'text-text-muted';
  const tier = attributeValueTier(field.value);
  return ATTRIBUTE_TIER_META.find((meta) => meta.tier === tier)?.className ?? 'text-text-primary';
}

function AttributeColorLegend() {
  return (
    <div
      className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-11 text-text-muted"
      data-testid="attribute-color-legend"
    >
      <span>数值配色（同游戏）：</span>
      {ATTRIBUTE_TIER_META.map((meta) => (
        <span key={meta.tier} className="inline-flex items-baseline gap-1">
          <span className={`font-mono font-bold tabular-nums ${meta.className}`}>{meta.range}</span>
          <span>{meta.label}</span>
        </span>
      ))}
      <span>未确认 / 缺失仍按状态着色</span>
    </div>
  );
}

function AttributeGroupCard({
  detail,
  group,
}: {
  detail: PlayerDetail;
  group: (typeof ATTRIBUTE_GROUPS)[number];
}) {
  const fields = group.fields.filter((name) => name in detail.attributes);
  const verifiedCount = fields.filter((name) => detail.attributes[name]?.status === 'verified').length;
  const unconfirmedCount = fields.filter((name) => detail.attributes[name]?.status === 'unconfirmed').length;
  const missingCount = fields.filter((name) => {
    const status = detail.attributes[name]?.status;
    return status === 'missing' || status === 'not_applicable';
  }).length;

  return (
    <section className="card overflow-hidden" data-testid={`attribute-group-${group.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle bg-surface-2/40 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h3 className="text-14 font-semibold text-text-primary">{group.label}</h3>
            <span className="text-11 text-text-muted">{group.description}</span>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 text-11 text-text-muted">
          {unconfirmedCount > 0 ? (
            <span className="font-medium text-warning">{unconfirmedCount} 项未确认</span>
          ) : null}
          {missingCount > 0 ? (
            <span className="font-medium text-danger">{missingCount} 项缺失</span>
          ) : null}
          <span className="font-mono tabular-nums">
            {verifiedCount}/{fields.length} 已验证
          </span>
        </span>
      </div>
      <div className="grid grid-cols-1 gap-x-6 px-4 py-1.5 sm:grid-cols-2">
        {fields.map((name) => {
          const field = detail.attributes[name];
          if (!field) return null;
          const sourceText = provenanceText(field);
          const showTag =
            field.verification_source === 'user_override' ||
            field.verification_source === 'inherited_build';
          const tier = attributeValueTier(field.value);
          return (
            <div
              key={name}
              className="flex items-center justify-between gap-2 border-b border-line-subtle/60 py-[7px] last:border-0"
              data-testid={`attr-row-${name}`}
              data-status={field.status}
              title={[field.note ?? STATUS_META[field.status].description, sourceText]
                .filter(Boolean)
                .join('\n')}
            >
              <span className="truncate text-12 text-text-secondary">{attributeLabel(name)}</span>
              <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                {showTag ? <VerificationTag field={field} /> : null}
                <span
                  className={`min-w-7 text-right font-mono text-13 font-semibold tabular-nums ${attributeValueTone(field)}`}
                  data-testid={`attr-value-${name}`}
                  data-tone={field.status === 'verified' ? (tier ?? undefined) : undefined}
                >
                  {fieldText(field)}
                </span>
                {field.status !== 'verified' ? (
                  <StatusBadge status={field.status} note={field.note} compact />
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function FieldRow({
  label,
  field,
  testId,
  displayText,
}: {
  label: string;
  field: FieldValueType | undefined;
  testId?: string;
  displayText?: string;
}) {
  if (!field) return null;
  const sourceText = provenanceText(field);
  return (
    <div
      className="flex items-center justify-between gap-3 border-b border-line-subtle/60 py-2.5 last:border-0"
      data-testid={testId}
      data-status={field.status}
      title={[field.note, sourceText].filter(Boolean).join('\n') || undefined}
    >
      <span className="min-w-0 text-12 text-text-secondary">{label}</span>
      <span className="flex flex-wrap items-center justify-end gap-1.5">
        <VerificationTag field={field} />
        <span
          className={`font-mono text-12 font-semibold tabular-nums ${
            field.status === 'unconfirmed'
              ? 'text-warning'
              : field.status === 'missing' || field.status === 'not_applicable'
                ? 'text-text-muted'
                : 'text-text-primary'
          }`}
        >
          {displayText ?? fieldText(field)}
        </span>
        {field.status !== 'verified' ? (
          <StatusBadge status={field.status} note={field.note} compact />
        ) : null}
      </span>
    </div>
  );
}

export function PlayerProfilePage({
  importId,
  playerUid,
  onBack,
}: {
  importId: string;
  playerUid: number;
  onBack: () => void;
}) {
  const [detail, setDetail] = useState<PlayerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.player
      .get(playerUid, importId)
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch((cause) => {
        if (!cancelled) setError(errorMessage(cause));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [playerUid, importId, reloadKey]);

  const dataQuality = (detail?.data_quality ?? {}) as DataQualityView;
  const qualityCounts = dataQuality.counts ?? {};
  const identityFields = dataQuality.identity_fields ?? {};
  const identityStatus = (
    key: 'age' | 'unique_id' | 'club_name',
    value: unknown,
  ): FieldStatus =>
    dataQuality.field_statuses?.[key] ??
    (value === null || value === undefined ? 'missing' : 'unconfirmed');
  const identityField = (
    key: 'age' | 'unique_id' | 'club_name',
    value: unknown,
  ): FieldValueType =>
    identityFields[key] ?? {
      value: value as FieldValueType['value'],
      status: identityStatus(key, value),
      note: null,
    };
  const positionEntries = useMemo(() => {
    if (!detail) return [];
    // 上方的「位置评分」面板已给出后端计算的位置评分。当前 FM27 存档不发布原始
    // 位置熟练度评分，这些 rating.* 字段只有缺失占位，不再在「位置」卡片里
    // 重复罗列；有值的原始评分、位置基础字段与数据质量统计保持不变。
    return Object.entries(detail.positions).filter(
      ([key, field]) => !(key.startsWith('rating.') && field.status === 'missing'),
    );
  }, [detail]);
  const contractEntries = useMemo(() => {
    if (!detail?.contract) return [];
    return Object.entries(detail.contract);
  }, [detail]);

  const abilityEntries = useMemo(() => {
    if (!detail) return [];
    return Object.entries(detail.ability);
  }, [detail]);
  // 原始位置熟练度评分缺失时，详情已用后端计算的「位置评分」面板呈现对应数据，
  // 因此缺失字段列表不再重复罗列这些占位；真正的缺失（如合同到期日）仍会列出。
  // 后端的 missing_fields / 四态计数保持原样，不隐藏原始质量证据。
  const missingFields = useMemo(
    () => (detail?.missing_fields ?? []).filter((field) => !field.startsWith('positions.rating.')),
    [detail],
  );
  const hiddenMissingRatingCount = (detail?.missing_fields.length ?? 0) - missingFields.length;

  if (loading) {
    return (
      <div className="space-y-5">
        <button type="button" className="btn btn-ghost h-9 px-2.5" onClick={onBack}>
          <ChevronLeftIcon size={16} />
          返回球员库
        </button>
        <PageLoading variant="detail" label="正在读取球员详情…" testId="profile-loading" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-5">
        <button type="button" className="btn btn-ghost h-9 px-2.5" onClick={onBack}>
          <ChevronLeftIcon size={16} />
          返回球员库
        </button>
        <ErrorPanel
          title="球员详情加载失败"
          message={error ?? '没有返回球员详情。'}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      </div>
    );
  }

  const ability = detail.ability;
  const caField = ability.current;
  const paField = ability.potential;
  const initials = (detail.name ?? '?').slice(0, 1).toUpperCase();
  const primaryPositionValue = detail.positions.primary_position?.value as string | null;
  const groupValue = detail.positions.group?.value as string | null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="btn btn-ghost h-9 px-2.5" onClick={onBack} data-testid="profile-back">
          <ChevronLeftIcon size={16} />
          返回球员库
        </button>
        <div className="flex items-center gap-3 font-mono text-11 text-text-muted">
          <span title="PitchLens 本地档案编号">档案 #{detail.player_uid}</span>
          {detail.unique_id !== null ? <span>游戏 ID {detail.unique_id}</span> : null}
        </div>
      </div>

      <section className="card relative overflow-hidden">
        <div className="h-1.5 w-full bg-accent" aria-hidden="true" />
        <div className="flex flex-wrap items-start justify-between gap-6 p-5 lg:p-6">
          <div className="flex min-w-0 items-start gap-4 lg:gap-5">
            <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-panel border border-accent/30 bg-accent-subtle font-mono text-28 font-bold text-accent">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1
                  className="truncate text-24 font-bold leading-tight tracking-tight text-text-primary lg:text-28"
                  data-testid="profile-name"
                >
                  {detail.name ?? '未知球员'}
                </h1>
                <StatusBadge status={detail.nation.status} note={detail.nation.note} compact />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-13 text-text-secondary">
                <span>{detail.age !== null ? `${detail.age} 岁` : '年龄 —'}</span>
                <span className="text-line-strong">·</span>
                <span>{detail.nation.label}</span>
                <span className="text-line-strong">·</span>
                <span>{detail.club.name ?? '俱乐部 —'}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="chip">
                  {primaryPositionValue ? `${primaryPositionValue} · ` : ''}
                  {positionLabel(primaryPositionValue)}
                </span>
                <span className="chip">{positionGroupLabel(groupValue)}</span>
                <span className="chip font-mono">导入 {importId.slice(0, 8)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-stretch gap-3">
            {[caField, paField].map((field, index) => {
              if (!field) return null;
              const label = index === 0 ? 'CA' : 'PA';
              const valueTone =
                field.status === 'unconfirmed'
                  ? 'text-warning'
                  : index === 0
                    ? 'text-status-verified'
                    : 'text-info';
              return (
                <div
                  key={label}
                  className="min-w-[136px] rounded-panel border border-line-subtle bg-surface-2/60 px-4 py-3.5"
                  data-testid={`ability-${label.toLowerCase()}`}
                  data-status={field.status}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-10 font-bold uppercase tracking-[0.1em] text-text-secondary">
                      {label} · {index === 0 ? '当前能力' : '潜力'}
                    </span>
                    <StatusDot status={field.status} />
                  </div>
                  <div
                    className={`mt-1 font-mono text-28 font-semibold leading-tight tabular-nums ${valueTone}`}
                  >
                    {fieldText(field)}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={field.status} note={field.note} compact />
                    <VerificationTag field={field} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {detail.nation.status !== 'verified' ? (
          <div className="px-5 pb-5 lg:px-6">
            <Notice tone="warn" title="国籍使用占位显示">
              该球员的 nation_id 未能解析为名称，界面使用 {detail.nation.label} 占位。你仍可用
              #&lt;nation_id&gt; 在球员库中精确筛选。
            </Notice>
          </div>
        ) : null}
      </section>

      <PositionScoresPanel scores={detail.position_scores} playerName={detail.name ?? null} />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 px-1">
            <div>
              <h2 className="text-18 font-semibold tracking-tight text-text-primary">属性</h2>
              <p className="mt-1 text-11 leading-5 text-text-muted">
                5 组共 {Object.keys(detail.attributes).length} 项 · 未标注状态的数值均为「已验证」，未确认与缺失会单独标出
              </p>
              <AttributeColorLegend />
            </div>
            <span
              className="chip"
              data-testid="ca-pa-source"
              title={
                [caField ? provenanceText(caField) : undefined, paField ? provenanceText(paField) : undefined]
                  .filter(Boolean)
                  .join('\n') || undefined
              }
            >
              {caField?.verification_source
                ? `CA/PA 来源：${VERIFICATION_SOURCE_SHORT[caField.verification_source] ?? caField.verification_label ?? caField.verification_source}`
                : 'CA/PA build 27.1.1+2511875 已对拍'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {ATTRIBUTE_GROUPS.map((group) => (
              <AttributeGroupCard key={group.id} detail={detail} group={group} />
            ))}
          </div>

          {Object.keys(detail.attributes).length === 0 ? (
            <EmptyState
              icon={<AlertIcon size={22} />}
              title="没有返回属性字段"
              description="该球员快照未包含 attributes_json。未返回的字段不会在界面上伪造。"
            />
          ) : null}
        </div>

        <div className="space-y-4">
          <section className="card p-5">
            <SectionHeader title="资料" subtitle="基本信息与字段来源" />
            <FieldRow label="年龄" field={identityField('age', detail.age)} testId="identity-age" />
            <FieldRow
              label="国籍"
              field={{ value: detail.nation.label, status: detail.nation.status, note: detail.nation.note }}
            />
            {(() => {
              const clubField = identityField('club_name', detail.club.name);
              const clubNote = [
                clubField.note,
                detail.club.club_uid ? `club_uid ${detail.club.club_uid}` : null,
              ]
                .filter(Boolean)
                .join('；');
              return (
                <FieldRow
                  label="俱乐部"
                  field={{ ...clubField, note: clubNote || null }}
                  testId="identity-club_name"
                />
              );
            })()}
            {detail.unique_id !== null ? (
              <FieldRow
                label="Unique ID（球员唯一编号）"
                field={identityField('unique_id', detail.unique_id)}
                testId="identity-unique_id"
              />
            ) : null}
          </section>

          <section className="card p-5">
            <SectionHeader
              title="合同"
              subtitle="合同字段按快照发布"
              right={<StatusBadge status={detail.contract_status} compact />}
            />
            {detail.contract === null ? (
              <Notice tone="info" title="合同信息未发布">
                该球员的合同字段为 not_applicable，界面显示 N/A，而不是 0 或空字符串。
              </Notice>
            ) : contractEntries.length === 0 ? (
              <div className="text-12 text-text-muted">合同对象为空。</div>
            ) : (
              <div>
                {contractEntries.map(([key, field]) => (
                  <FieldRow
                    key={key}
                    label={CONTRACT_LABELS[key] ?? key}
                    field={field}
                    testId={`contract-row-${key}`}
                    displayText={contractFieldText(key, field)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="card p-5" data-testid="profile-positions">
            <SectionHeader
              title="位置"
              subtitle={`${positionEntries.length} 个位置字段`}
              right={
                <StatusBadge
                  status={detail.positions.primary_position?.status ?? 'missing'}
                  compact
                />
              }
            />
            {positionEntries.length === 0 ? (
              <div className="text-12 text-text-muted">该球员没有位置数据。</div>
            ) : (
              <div>
                {positionEntries.map(([key, field]) => {
                  const label =
                    POSITION_FIELD_LABELS[key] ??
                    (key.startsWith('rating.')
                      ? `评分 ${positionLabel(key.slice('rating.'.length))}`
                      : key);
                  return (
                    <FieldRow key={key} label={label} field={field} testId={`position-row-${key}`} />
                  );
                })}
              </div>
            )}
          </section>

          <section className="card p-5">
            <SectionHeader
              title="数据质量"
              subtitle={
                dataQuality.snapshot_status
                  ? `快照状态：${STATUS_META[dataQuality.snapshot_status].label}`
                  : '字段级质量'
              }
            />
            <div className="grid grid-cols-2 gap-2.5">
              {(['verified', 'unconfirmed', 'missing', 'not_applicable'] as FieldStatus[]).map(
                (status) => (
                  <div
                    key={status}
                    className="rounded-control border border-line-subtle bg-surface-2/60 px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-10 font-semibold text-text-secondary">
                        {STATUS_META[status].label}
                      </span>
                      <StatusDot status={status} />
                    </div>
                    <div
                      className="mt-1 font-mono text-18 font-semibold tabular-nums text-text-primary"
                      data-testid={`profile-quality-${status}`}
                    >
                      {qualityCounts[status] === undefined
                        ? '—'
                        : formatNumber(qualityCounts[status])}
                    </div>
                  </div>
                ),
              )}
            </div>

            {detail.unverified_fields.length > 0 ? (
              <div className="mt-4">
                <div className="mb-1.5 flex items-center gap-1.5 text-11 font-semibold text-warning">
                  <InfoIcon size={13} /> 未确认字段（{detail.unverified_fields.length}）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {detail.unverified_fields.map((field) => (
                    <span key={field} className="chip text-10">
                      {humanFieldLabel(field)}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {hiddenMissingRatingCount > 0 ? (
              <p className="mt-3 text-11 leading-5 text-text-muted" data-testid="profile-hidden-rating-note">
                原始位置评分已由上方「位置评分」展示，对应的缺失占位不再重复列出。
              </p>
            ) : null}

            {missingFields.length > 0 ? (
              <div className="mt-4" data-testid="profile-missing-fields">
                <div className="mb-1.5 flex items-center gap-1.5 text-11 font-semibold text-danger">
                  <AlertIcon size={13} /> 缺失字段（{missingFields.length}）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {missingFields.map((field) => (
                    <span key={field} className="chip text-10">
                      {humanFieldLabel(field)}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {detail.warnings.length > 0 ? (
              <div className="mt-3 rounded-control border border-warning/25 bg-warning/[0.06] p-3 text-11 leading-5 text-warning">
                {detail.warnings.join('；')}
              </div>
            ) : null}
          </section>

          <section className="card p-5">
            <div className="flex items-center gap-2">
              <TrophyIcon size={16} className="text-accent" />
              <div className="text-14 font-semibold text-text-primary">能力明细</div>
            </div>
            <p className="mt-1 text-11 text-text-muted">后端返回的 ability 字段（仅展示存在的键）</p>
            <div className="mt-2">
              {abilityEntries.map(([key, field]) => (
                <FieldRow key={key} label={ABILITY_LABELS[key] ?? key} field={field} />
              ))}
            </div>
          </section>

          <div className="flex items-start gap-2 px-1 text-11 leading-5 text-text-muted">
            <InfoIcon size={13} className="mt-0.5 shrink-0" />
            <span className="flex-1">
              字段状态以每条 field_quality 为准；未返回计数的状态显示为 —，不按 0 处理。
              来源标签只说明已验证字段的证据出处，不改变四态徽章与计数。
            </span>
            <button
              type="button"
              className="btn btn-ghost h-8 shrink-0 px-2.5 text-11"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={loading}
            >
              <RefreshIcon size={13} /> 刷新
            </button>
          </div>
        </div>
      </div>

      <div className="px-1 text-11 leading-5 text-text-muted">
        快照级 quality_status 不整体升级为 verified；徽章依据每个字段的 field_quality 行。
        {typeof dataQuality.nation_name_status === 'string'
          ? ` nation.name 状态：${STATUS_META[dataQuality.nation_name_status].label}。`
          : ''}
      </div>
    </div>
  );
}
