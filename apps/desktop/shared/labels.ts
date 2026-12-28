import type {
  ContractValueState,
  FieldProvenance,
  FieldStatus,
  PositionGroup,
  VerificationSource,
} from './types';

export interface AttributeGroupDefinition {
  id: string;
  label: string;
  description: string;
  fields: string[];
}

export const ATTRIBUTE_GROUPS: AttributeGroupDefinition[] = [
  {
    id: 'technical',
    label: '技术',
    description: '有球技术与定位球',
    fields: [
      'crossing',
      'dribbling',
      'finishing',
      'heading',
      'long_shots',
      'marking',
      'off_the_ball',
      'passing',
      'penalty_taking',
      'tackling',
      'first_touch',
      'technique',
      'corners',
      'free_kick_taking',
      'long_throws',
    ],
  },
  {
    id: 'goalkeeping',
    label: '门将',
    description: '门将专项技术',
    fields: [
      'handling',
      'aerial_reach',
      'command_of_area',
      'communication',
      'kicking',
      'throwing',
      'one_on_ones',
      'reflexes',
      'eccentricity',
      'rushing_out',
      'punching',
    ],
  },
  {
    id: 'mental',
    label: '精神',
    description: '心理与比赛阅读',
    fields: [
      'vision',
      'anticipation',
      'decisions',
      'positioning',
      'flair',
      'teamwork',
      'work_rate',
      'leadership',
      'bravery',
      'aggression',
      'determination',
      'composure',
      'concentration',
    ],
  },
  {
    id: 'physical',
    label: '身体',
    description: '身体素质',
    fields: [
      'acceleration',
      'strength',
      'stamina',
      'pace',
      'jumping_reach',
      'balance',
      'agility',
      'natural_fitness',
    ],
  },
  {
    id: 'hidden',
    label: '隐藏',
    description: '性格与稳定性',
    fields: [
      'dirtiness',
      'consistency',
      'important_matches',
      'injury_proneness',
      'versatility',
    ],
  },
];

export const ATTRIBUTE_LABELS: Record<string, string> = {
  crossing: '传中',
  dribbling: '盘带',
  finishing: '射门',
  heading: '头球',
  long_shots: '远射',
  marking: '盯人',
  off_the_ball: '无球跑动',
  passing: '传球',
  penalty_taking: '点球',
  tackling: '抢断',
  first_touch: '停球',
  technique: '技术',
  corners: '角球',
  free_kick_taking: '任意球',
  long_throws: '界外球',
  handling: '手控球',
  aerial_reach: '制空范围',
  command_of_area: '控制禁区',
  communication: '沟通',
  kicking: '开球',
  throwing: '抛球',
  one_on_ones: '一对一',
  reflexes: '反应',
  eccentricity: '神经质',
  rushing_out: '出击',
  punching: '击球',
  vision: '视野',
  anticipation: '预判',
  decisions: '决断',
  positioning: '位置感',
  flair: '才华',
  teamwork: '团队合作',
  work_rate: '工作投入',
  leadership: '领导力',
  bravery: '勇敢',
  aggression: '侵略性',
  determination: '意志力',
  composure: '冷静',
  concentration: '专注',
  acceleration: '加速',
  strength: '强壮',
  stamina: '耐力',
  pace: '速度',
  jumping_reach: '弹跳',
  balance: '平衡',
  agility: '灵活',
  natural_fitness: '体质',
  dirtiness: '肮脏',
  consistency: '稳定性',
  important_matches: '大赛发挥',
  injury_proneness: '受伤倾向',
  versatility: '多面性',
};

export const POSITION_LABELS: Record<string, string> = {
  GK: '门将',
  SW: '清道夫',
  DL: '左后卫',
  DC: '中后卫',
  DR: '右后卫',
  DM: '后腰',
  ML: '左中场',
  MC: '中前卫',
  MR: '右中场',
  AML: '左边锋',
  AMC: '前腰',
  AMR: '右边锋',
  STC: '中锋',
  WBL: '左翼卫',
  WBR: '右翼卫',
};

export const POSITION_GROUP_LABELS: Record<PositionGroup, string> = {
  goalkeeper: '门将',
  defender: '后卫',
  midfielder: '中场',
  attacker: '前锋',
  unknown: '未知',
};

export const STATUS_META: Record<
  FieldStatus,
  { label: string; short: string; description: string; tone: string }
> = {
  verified: {
    label: '已验证',
    short: '已验证',
    description:
      '该字段已验证：来源可能是 fmsave 注册表验证、人工对拍、继承自已验证 build，或用户指定验证（未人工对拍）；具体来源见字段旁标签与说明。',
    tone: 'verified',
  },
  unconfirmed: {
    label: '未确认',
    short: '未确认',
    description: '值已解析，但尚未通过 fmsave 对拍确认准确性。',
    tone: 'unconfirmed',
  },
  missing: {
    label: '缺失',
    short: '缺失',
    description: '该字段没有可用值，UI 以占位符显示，不显示为 0。',
    tone: 'missing',
  },
  not_applicable: {
    label: '不适用',
    short: 'N/A',
    description: '该存档 / 位置不发布此字段，UI 显示 N/A。',
    tone: 'not-applicable',
  },
};

/**
 * Provenance shown next to a verified field. These are source descriptions,
 * not extra verification states: the badge itself stays one of the four.
 */
export const VERIFICATION_SOURCE_LABELS: Record<VerificationSource, string> = {
  fmsave_verified: 'fmsave 注册表已验证',
  manual_spotcheck: '人工对拍已验证',
  inherited_build: '继承自已验证 build',
  user_override: '用户指定验证，未人工对拍',
};

/** Short corner-label wording for source badges/tooltips. */
export const VERIFICATION_SOURCE_SHORT: Record<VerificationSource, string> = {
  fmsave_verified: 'fmsave 已验证',
  manual_spotcheck: '人工对拍',
  inherited_build: '继承自已验证 build',
  user_override: '用户指定，未对拍',
};

export function verificationSourceLabel(
  source: VerificationSource | null | undefined,
): string | undefined {
  return source ? VERIFICATION_SOURCE_LABELS[source] : undefined;
}

/**
 * Human-readable provenance line for hover/details. Returns undefined for
 * anything that is not a verified field carrying a source.
 */
export function provenanceText(field: FieldProvenance & { status: FieldStatus }): string | undefined {
  if (field.status !== 'verified' || !field.verification_source) return undefined;
  const label =
    VERIFICATION_SOURCE_LABELS[field.verification_source] ??
    field.verification_label ??
    field.verification_source;
  const parts = [label];
  if (field.verification_source === 'inherited_build' && field.inherited_from_build) {
    parts.push(`继承自 build ${field.inherited_from_build}`);
  }
  if (field.verification_source === 'user_override') {
    parts.push('用户明确指定，无需人工对拍');
  }
  if (field.evidence_ref) parts.push(`证据：${field.evidence_ref}`);
  return parts.join(' · ');
}

export const ABILITY_LABELS: Record<string, string> = {
  current: '当前能力 (CA)',
  potential: '潜力 (PA)',
  potential_range_code: '潜力区间代码',
};

export const POSITION_FIELD_LABELS: Record<string, string> = {
  primary_position: '主打位置',
  group: '位置组',
  natural: '天然位置',
  accomplished: '熟练位置',
};

export const CONTRACT_LABELS: Record<string, string> = {
  wage: '周薪（存档单位，未转换）',
  value: '身价（存档单位，未转换）',
  start: '合同开始',
  end: '合同到期',
  expiry: '合同到期',
  squad_status: '队内地位',
  kind: '合同类型',
  on_loan: '租借',
};

/** fmsave SquadStatus labels (lower-case member names). */
export const SQUAD_STATUS_LABELS: Record<string, string> = {
  star_player: '明星球员',
  important_player: '重要球员',
  regular_starter: '常规首发',
  squad_player: '一线队球员',
  impact_sub: '替补奇兵',
  fringe_player: '边缘球员',
  emergency_backup: '紧急替补',
  breakthrough_prospect: '突破性新秀',
  future_prospect: '未来新星',
  youngster: '年轻球员',
  b_team_regular: 'B 队常规球员',
  first_choice_goalkeeper: '一号门将',
  cup_goalkeeper: '杯赛门将',
  domestic_cup_goalkeeper: '国内杯赛门将',
  continental_cup_goalkeeper: '洲际杯赛门将',
  backup: '替补门将',
  goalkeeper_emergency_backup: '门将紧急替补',
  surplus_to_requirements: '冗余球员',
};

/** fmsave ContractType labels (lower-case member names). */
export const CONTRACT_KIND_LABELS: Record<string, string> = {
  full_time: '全职合同',
  youth: '青年合同',
};

/**
 * Format an fmsave coded value ({label, raw}) into readable text.  Legacy
 * string values pass through; unknown codes keep their raw number.
 */
export function formatCodedValue(value: unknown, labels: Record<string, string>): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return '—';
    return labels[text.toLowerCase()] ?? text;
  }
  if (typeof value === 'number') return String(value);
  if (typeof value === 'object') {
    const record = value as { label?: unknown; raw?: unknown };
    const raw = typeof record.raw === 'number' ? record.raw : null;
    const label = typeof record.label === 'string' ? record.label.trim() : '';
    if (label && label.toLowerCase() !== 'unknown') {
      return labels[label.toLowerCase()] ?? label;
    }
    return raw !== null ? `未知（代码 ${raw}）` : '未知';
  }
  return '—';
}

export function attributeLabel(name: string): string {
  return ATTRIBUTE_LABELS[name] ?? name;
}

export function positionLabel(code: string | null | undefined): string {
  if (!code) return '—';
  return POSITION_LABELS[code] ?? code;
}

export function positionGroupLabel(group: string | null | undefined): string {
  if (!group) return '—';
  return POSITION_GROUP_LABELS[group as PositionGroup] ?? group;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('zh-CN').format(value);
}

const compactAmountFormatter = new Intl.NumberFormat('zh-CN', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** 中文数量级简写：10000000 → 1000万，120000000 → 1.2亿；不足 1 万保持原整数。 */
export function formatCompactAmount(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return compactAmountFormatter.format(value);
}

/**
 * Display text for a sentinel transfer-value state.  The save stores
 * 300,000,000 for "not for sale", 0 for a zero value, and an unset sentinel
 * for players not yet valued; none of these are real numeric valuations.
 */
export function contractValueText(field: {
  value: unknown;
  value_state?: ContractValueState | null;
}): string | null {
  switch (field.value_state) {
    case 'placeholder':
      return '非卖品';
    case 'unset':
      return '未评估';
    case 'zero':
      return '0';
    case 'ok':
      return typeof field.value === 'number' ? formatCompactAmount(field.value) : null;
    default:
      return null;
  }
}

export function formatDecimal(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toFixed(digits);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = units[0];
  for (let i = 1; i < units.length && value >= 1024; i += 1) {
    value /= 1024;
    unit = units[i] as string;
  }
  return `${value.toFixed(1)} ${unit}`;
}

export function formatDuration(milliseconds: number | null | undefined): string {
  if (milliseconds === null || milliseconds === undefined) return '—';
  if (milliseconds < 1000) return `${Math.round(milliseconds)} ms`;
  const seconds = milliseconds / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} 秒`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return `${minutes} 分 ${rest} 秒`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
