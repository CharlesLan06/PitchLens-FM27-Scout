import { ATTRIBUTE_GROUPS, attributeLabel } from '@shared/labels';
import type { ComparisonResult, FieldStatus } from '@shared/types';

/** All 52 attributes in registry order (technical → goalkeeping → mental → physical → hidden). */
export const ALL_ATTRIBUTES: string[] = ATTRIBUTE_GROUPS.flatMap((group) => group.fields);

export const DEFAULT_WEIGHT = 1;

/** Twelve attributes that are meaningful for every outfield position by default. */
export const DEFAULT_RADAR_ATTRIBUTES = [
  'finishing',
  'passing',
  'dribbling',
  'first_touch',
  'technique',
  'tackling',
  'marking',
  'vision',
  'decisions',
  'composure',
  'acceleration',
  'stamina',
];

export type WeightMap = Record<string, number>;

export function defaultWeights(): WeightMap {
  return Object.fromEntries(ALL_ATTRIBUTES.map((attribute) => [attribute, DEFAULT_WEIGHT]));
}

export function isCustomWeights(weights: WeightMap): boolean {
  return ALL_ATTRIBUTES.some((attribute) => (weights[attribute] ?? DEFAULT_WEIGHT) !== DEFAULT_WEIGHT);
}

/** Backend normalises the numbers; we only decide whether the user customised anything. */
export function weightPayload(weights: WeightMap): WeightMap | undefined {
  if (!isCustomWeights(weights)) return undefined;
  return Object.fromEntries(
    ALL_ATTRIBUTES.map((attribute) => [attribute, weights[attribute] ?? DEFAULT_WEIGHT]),
  );
}

export function setGroupWeight(
  weights: WeightMap,
  groupId: string,
  value: number,
): WeightMap {
  const group = ATTRIBUTE_GROUPS.find((entry) => entry.id === groupId);
  if (!group) return weights;
  const next = { ...weights };
  for (const field of group.fields) next[field] = value;
  return next;
}

export function groupWeightSummary(weights: WeightMap, groupId: string): string {
  const group = ATTRIBUTE_GROUPS.find((entry) => entry.id === groupId);
  if (!group) return '—';
  const values = new Set(group.fields.map((field) => weights[field] ?? DEFAULT_WEIGHT));
  if (values.size === 1) return String([...values][0]);
  return '混合';
}

export interface HonestyRow {
  uid: number;
  name: string;
  missingAttributes: number;
  unconfirmedAttributes: number;
  caStatus: FieldStatus;
  paStatus: FieldStatus;
  snapshotStatus: FieldStatus;
  missingKeys: string[];
}

/** One row per compared player describing data gaps; drives the honesty banner. */
export function honestyRows(result: ComparisonResult): HonestyRow[] {
  const metricStatus = new Map<string, Record<number, FieldStatus>>();
  for (const metric of result.metrics) {
    const byUid: Record<number, FieldStatus> = {};
    for (const [uid, status] of Object.entries(metric.statuses)) {
      byUid[Number(uid)] = status;
    }
    metricStatus.set(metric.key, byUid);
  }

  return result.players.map((player) => {
    const uid = player.player_uid;
    let missingAttributes = 0;
    let unconfirmedAttributes = 0;
    const missingKeys: string[] = [];
    for (const attribute of ALL_ATTRIBUTES) {
      const status = metricStatus.get(attribute)?.[uid] ?? 'missing';
      if (status === 'missing' || status === 'not_applicable') {
        missingAttributes += 1;
        missingKeys.push(attribute);
      } else if (status === 'unconfirmed') {
        unconfirmedAttributes += 1;
      }
    }
    const ability = result.ability[String(uid)];
    return {
      uid,
      name: player.name ?? `#${uid}`,
      missingAttributes,
      unconfirmedAttributes,
      caStatus: ability?.ca.status ?? 'missing',
      paStatus: ability?.pa.status ?? 'missing',
      snapshotStatus: ability?.snapshot_quality ?? 'missing',
      missingKeys,
    };
  });
}

export function attributeName(attribute: string): string {
  return attributeLabel(attribute);
}

/** Attributes with at least one present value among the selected players. */
export function presentAttributes(result: ComparisonResult): string[] {
  return ALL_ATTRIBUTES.filter((attribute) => {
    const metric = result.metrics.find((entry) => entry.key === attribute);
    if (!metric) return false;
    return Object.values(metric.values).some((value) => value !== null && value !== undefined);
  });
}

/** True when every selected player has a numeric value for the attribute. */
export function attributeCompleteForAll(
  result: ComparisonResult,
  attribute: string,
  uids: number[],
): boolean {
  const metric = result.metrics.find((entry) => entry.key === attribute);
  if (!metric) return false;
  return uids.every((uid) => {
    const value = metric.values[String(uid)];
    return value !== null && value !== undefined;
  });
}
