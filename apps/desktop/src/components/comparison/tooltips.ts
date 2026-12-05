import { STATUS_META, attributeLabel } from '@shared/labels';
import type { FieldStatus } from '@shared/types';

/**
 * Shared tooltip formatting for the comparison charts. Kept as pure functions so
 * the honesty rules (missing is never rendered as 0, unconfirmed is always
 * labelled) can be unit-tested without an Electron window.
 */
export function statusSuffix(status: FieldStatus | undefined | null): string {
  if (!status || status === 'verified') return '';
  if (status === 'unconfirmed') return '（未确认）';
  return `（${STATUS_META[status].label}）`;
}

export function formatMetricValue(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : String(value);
}

export function radarTooltipLines(input: {
  seriesName: string;
  values: Array<number | null | undefined>;
  attributes: string[];
  statusOf: (attribute: string) => FieldStatus | undefined;
}): string {
  const lines = [input.seriesName];
  input.attributes.forEach((attribute, index) => {
    const value = formatMetricValue(input.values[index]);
    lines.push(`${attributeLabel(attribute)}：${value}${statusSuffix(input.statusOf(attribute))}`);
  });
  return lines.join('<br/>');
}

export function heatmapTooltipLine(input: {
  playerLabel: string;
  attribute: string;
  value: number | null | undefined;
  status: FieldStatus | undefined;
}): string {
  return `${input.playerLabel}<br/>${attributeLabel(input.attribute)}：${formatMetricValue(
    input.value,
  )}${statusSuffix(input.status)}`;
}
