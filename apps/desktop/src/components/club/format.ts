export function closenessLabel(score: number | null): string {
  if (score === null) return '—';
  if (score >= 16) return '非常契合';
  if (score >= 13) return '契合';
  if (score >= 10) return '可用';
  return '勉强';
}

export function formatFit(score: number | null | undefined): string {
  if (score === null || score === undefined) return '—';
  return score.toFixed(1);
}

export function formatSourceLabel(source: string): string {
  if (source === 'save_position_rating') return '存档位置熟练度';
  if (source === 'editorial_position_score') return '编辑位置评分';
  return '缺失';
}
