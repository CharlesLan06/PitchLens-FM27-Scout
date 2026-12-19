/**
 * Display-only Chinese names for the built-in role profiles. The backend keeps
 * canonical English names/codes; the UI shows a Chinese label where it knows
 * the role and falls back to the backend text for custom or future profiles.
 */
export const ROLE_DISPLAY: Record<string, { name: string; description: string }> = {
  goalkeeper: { name: '门将', description: '优先扑救，其次出球与禁区控制。' },
  centre_back: { name: '中后卫', description: '赢下对抗、守住位置并赢得高空球。' },
  full_back: { name: '边后卫', description: '攻守兼备的边路防守者：回追速度、传中与耐力。' },
  defensive_midfielder: { name: '后腰', description: '保护后防线，负责拦截、回收与出球。' },
  central_midfielder: { name: '中前卫', description: '连接攻防的全能中场，覆盖与传球并重。' },
  playmaker: { name: '组织核心', description: '前场创造者：视野、传球质量与即兴发挥。' },
  winger: { name: '边锋', description: '边路一对一威胁，兼具传中与回追速度。' },
  striker: { name: '中锋', description: '禁区终结者：跑位、射门与制空能力。' },
};

export function roleDisplayName(code: string | null | undefined, fallback: string): string {
  if (!code) return fallback;
  return ROLE_DISPLAY[code]?.name ?? fallback;
}

export function roleDisplayDescription(code: string | null | undefined, fallback: string): string {
  if (!code) return fallback;
  return ROLE_DISPLAY[code]?.description ?? fallback;
}
