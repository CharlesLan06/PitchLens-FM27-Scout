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
  CONTRACT_LABELS,
  POSITION_FIELD_LABELS,
  STATUS_META,
  VERIFICATION_SOURCE_SHORT,
  attributeLabel,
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
  UserIcon,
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

function AttributeGroupCard({
  detail,
  group,
}: {
  detail: PlayerDetail;
  group: (typeof ATTRIBUTE_GROUPS)[number];
}) {
  const fields = group.fields.filter((name) => name in detail.attributes);
  const verifiedCount = fields.filter((name) => detail.attributes[name]?.status === 'verified').length;

  return (
    <section className="card-flat overflow-hidden" data-testid={`attribute-group-${group.id}`}>
      <div className="flex items-center justify-between gap-2 border-b border-line-soft px-4 py-3">
        <div>
          <div className="text-12 font-semibold text-ink">{group.label}</div>
          <div className="mt-0.5 text-10 text-faint">{group.description}</div>
        </div>
        <span className="chip font-mono text-9">
          {verifiedCount}/{fields.length} 已验证
        </span>
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-0 px-4 py-1.5 sm:grid-cols-2">
        {fields.map((name) => {
          const field = detail.attributes[name];
          if (!field) return null;
          const sourceText = provenanceText(field);
          const showTag =
            field.verification_source === 'user_override' ||
            field.verification_source === 'inherited_build';
          return (
            <div
              key={name}
              className="flex items-center justify-between gap-2 border-b border-line-soft/60 py-[7px] last:border-0"
              data-testid={`attr-row-${name}`}
              data-status={field.status}
              title={
                [field.note ?? STATUS_META[field.status].description, sourceText]
                  .filter(Boolean)
                  .join('\n')
              }
            >
              <span className="truncate text-11 text-muted">{attributeLabel(name)}</span>
              <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                {showTag ? <VerificationTag field={field} /> : null}
                <span
                  className={`min-w-6 text-right font-mono text-12 ${
                    field.status === 'missing' || field.status === 'not_applicable'
                      ? 'text-text-muted'
                      : field.status === 'unconfirmed'
                        ? 'text-warning'
                        : 'text-ink'
                  }`}
                >
                  {fieldText(field)}
                </span>
                <StatusBadge status={field.status} note={field.note} compact />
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
}: {
  label: string;
  field: FieldValueType | undefined;
  testId?: string;
}) {
  if (!field) return null;
  const sourceText = provenanceText(field);
  return (
    <div
      className="flex items-center justify-between gap-3 border-b border-line-soft/60 py-2 last:border-0"
      data-testid={testId}
      data-status={field.status}
      title={[field.note, sourceText].filter(Boolean).join('\n') || undefined}
    >
      <span className="text-11 text-muted">{label}</span>
      <span className="flex flex-wrap items-center justify-end gap-1.5">
        <VerificationTag field={field} />
        <span className="font-mono text-12 text-ink">{fieldText(field)}</span>
        <StatusBadge status={field.status} note={field.note} compact />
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
      <div className="space-y-4">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ChevronLeftIcon size={15} />
          返回球员库
        </button>
        <PageLoading variant="detail" label="正在读取球员详情…" testId="profile-loading" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ChevronLeftIcon size={15} />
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button type="button" className="btn btn-ghost" onClick={onBack} data-testid="profile-back">
          <ChevronLeftIcon size={15} />
          返回球员库
        </button>
        <div className="flex items-center gap-2 text-10 text-faint">
          <span className="font-mono">player_uid {detail.player_uid}</span>
          {detail.unique_id !== null ? (
            <span className="font-mono">unique_id {detail.unique_id}</span>
          ) : null}
        </div>
      </div>

      <section className="card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-10 -top-24 h-56 w-56 rounded-full bg-accent/[0.06] blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-panel border border-accent/30 bg-gradient-to-br from-emerald-400/20 to-sky-400/5 font-mono text-24 font-semibold text-accent">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-24 font-semibold tracking-tight text-ink" data-testid="profile-name">
                  {detail.name ?? '未知球员'}
                </h1>
                <StatusBadge status={detail.nation.status} note={detail.nation.note} compact />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-12 text-muted">
                <span>{detail.age !== null ? `${detail.age} 岁` : '年龄 —'}</span>
                <span className="text-line">·</span>
                <span>{detail.nation.label}</span>
                <span className="text-line">·</span>
                <span>{detail.club.name ?? '俱乐部 —'}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="chip">
                  {positionLabel(detail.positions.primary_position?.value as string | null)}
                </span>
                <span className="chip">
                  {positionGroupLabel(detail.positions.group?.value as string | null)}
                </span>
                <span className="chip font-mono">
                  导入 {importId.slice(0, 8)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-stretch gap-2.5">
            {[caField, paField].map((field, index) => {
              if (!field) return null;
              const label = index === 0 ? 'CA' : 'PA';
              return (
                <div
                  key={label}
                  className="card-flat min-w-[104px] px-3.5 py-3"
                  data-testid={`ability-${label.toLowerCase()}`}
                  data-status={field.status}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-10 font-semibold uppercase tracking-wider text-faint">
                      {label} · {index === 0 ? '当前能力' : '潜力'}
                    </span>
                    <StatusDot status={field.status} />
                  </div>
                  <div
                    className={`mt-1 font-mono text-28 font-semibold leading-8 ${
                      index === 0 ? 'text-status-verified' : 'text-info'
                    }`}
                  >
                    {fieldText(field)}
                  </div>
                  <div className="mt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={field.status} note={field.note} compact />
                      <VerificationTag field={field} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {detail.nation.status !== 'verified' ? (
          <div className="relative mt-4">
            <Notice tone="warn" title="国籍使用占位显示">
              该球员的 nation_id 未能解析为名称，界面使用 {detail.nation.label} 占位。你仍可用
              #&lt;nation_id&gt; 在球员库中精确筛选。
            </Notice>
          </div>
        ) : null}
      </section>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <div>
              <h2 className="text-15 font-semibold text-ink">属性</h2>
              <p className="text-11 text-muted">
                5 组共 {Object.keys(detail.attributes).length} 项 · 每项独立四态徽章
              </p>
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

          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
            {ATTRIBUTE_GROUPS.map((group) => (
              <AttributeGroupCard key={group.id} detail={detail} group={group} />
            ))}
          </div>

          {Object.keys(detail.attributes).length === 0 ? (
            <EmptyState
              icon={<AlertIcon size={20} />}
              title="没有返回属性字段"
              description="该球员快照未包含 attributes_json。未返回的字段不会在界面上伪造。"
            />
          ) : null}
        </div>

        <div className="space-y-4">
          <section className="card p-4">
            <SectionHeader title="资料" subtitle="仅显示后端返回的字段" />
            <FieldRow label="年龄" field={identityField('age', detail.age)} testId="identity-age" />
            <FieldRow label="国籍" field={{ value: detail.nation.label, status: detail.nation.status, note: detail.nation.note }} />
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

          <PositionScoresPanel scores={detail.position_scores} playerName={detail.name ?? null} />

          <section className="card p-4" data-testid="profile-positions">
            <SectionHeader
              title="位置"
              subtitle={`${positionEntries.length} 个位置字段`}
              right={<StatusBadge status={detail.positions.primary_position?.status ?? 'missing'} compact />}
            />
            {positionEntries.length === 0 ? (
              <div className="text-11 text-muted">该球员没有位置数据。</div>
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

          <section className="card p-4">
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
              <div className="text-11 text-muted">合同对象为空。</div>
            ) : (
              <div>
                {contractEntries.map(([key, field]) => (
                  <FieldRow key={key} label={CONTRACT_LABELS[key] ?? key} field={field} />
                ))}
              </div>
            )}
          </section>

          <section className="card p-4">
            <SectionHeader
              title="数据质量"
              subtitle={
                dataQuality.snapshot_status
                  ? `快照状态：${STATUS_META[dataQuality.snapshot_status].label}`
                  : '字段级质量'
              }
            />
            <div className="grid grid-cols-2 gap-2">
              {(['verified', 'unconfirmed', 'missing', 'not_applicable'] as FieldStatus[]).map(
                (status) => (
                  <div key={status} className="card-flat px-2.5 py-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-9 uppercase tracking-wider text-faint">
                        {STATUS_META[status].label}
                      </span>
                      <StatusDot status={status} />
                    </div>
                    <div
                      className="mt-0.5 font-mono text-15 text-ink"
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
              <div className="mt-3">
                <div className="mb-1 flex items-center gap-1.5 text-10 font-semibold uppercase tracking-wider text-warning">
                  <InfoIcon size={12} /> 未确认字段（{detail.unverified_fields.length}）
                </div>
                <div className="flex flex-wrap gap-1">
                  {detail.unverified_fields.map((field) => (
                    <span key={field} className="chip text-9">
                      {humanFieldLabel(field)}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {hiddenMissingRatingCount > 0 ? (
              <p className="mt-3 text-10 leading-4 text-muted" data-testid="profile-hidden-rating-note">
                原始位置评分已由上方「位置评分」展示，对应的缺失占位不再重复列出。
              </p>
            ) : null}

            {missingFields.length > 0 ? (
              <div className="mt-3" data-testid="profile-missing-fields">
                <div className="mb-1 flex items-center gap-1.5 text-10 font-semibold uppercase tracking-wider text-danger">
                  <AlertIcon size={12} /> 缺失字段（{missingFields.length}）
                </div>
                <div className="flex flex-wrap gap-1">
                  {missingFields.map((field) => (
                    <span key={field} className="chip text-9">
                      {humanFieldLabel(field)}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {detail.warnings.length > 0 ? (
              <div className="mt-3 rounded-control border border-warning/20 bg-warning/[0.04] p-2.5 text-10 leading-4 text-warning">
                {detail.warnings.join('；')}
              </div>
            ) : null}
          </section>

          <section className="card p-4">
            <div className="flex items-center gap-2">
              <TrophyIcon size={15} className="text-status-verified" />
              <div className="text-12 font-semibold text-ink">能力明细</div>
            </div>
            <p className="mt-0.5 text-10 text-faint">
              后端返回的 ability 字段（仅展示存在的键）
            </p>
            <div className="mt-2">
              {abilityEntries.map(([key, field]) => (
                <FieldRow key={key} label={ABILITY_LABELS[key] ?? key} field={field} />
              ))}
            </div>
          </section>

          <div className="flex items-center gap-2 px-1 text-10 text-faint">
            <UserIcon size={12} />
            字段状态以每条 field_quality 为准；未返回计数的状态显示为 —，不按 0 处理。
            来源标签只说明已验证字段的证据出处，不改变四态徽章与计数。
            <button
              type="button"
              className="btn btn-ghost ml-auto h-7 px-2 text-10"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={loading}
            >
              <RefreshIcon size={12} /> 刷新
            </button>
          </div>
        </div>
      </div>

      <div className="text-10 text-faint">
        快照级 quality_status 不整体升级为 verified；徽章依据每个字段的 field_quality 行。
        {typeof dataQuality.nation_name_status === 'string'
          ? ` nation.name 状态：${STATUS_META[dataQuality.nation_name_status].label}。`
          : ''}
      </div>
    </div>
  );
}
