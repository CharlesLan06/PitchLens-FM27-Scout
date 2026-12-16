import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { DEMO_DB, REAL_SAVE, REPO_ROOT, freshDbPath, launchApp, queueOpenDialog } from './e2e/helpers';

/**
 * Task 3C screenshot baseline / acceptance set.
 *
 * Rules this file follows:
 * - fixed data only: `backend/var/real.db` (single ready import) and the demo
 *   database (`backend/var/demo-desktop.db` or the freshly seeded `e2e-demo.db`);
 * - fixed viewports: 1440x900 and 1920x1080, applied through a CDP metrics
 *   override, and every PNG asserts its own pixel size;
 * - one capture = one visible viewport (no full-page shots of long pages);
 *   large areas are additionally captured as element shots;
 * - `SHOT_PAGES=import,database` limits a run to some pages so the set can be
 *   regenerated in chunks instead of re-shooting everything every time.
 *
 * Run:  SHOT_PHASE=before pnpm exec playwright test --project=screenshots
 *       SHOT_PHASE=after  SHOT_PAGES=gapmatrix,radar pnpm exec playwright test --project=screenshots
 */
const PHASE = process.env.SHOT_PHASE === 'before' ? 'before' : 'after';
const ROOT = path.join(REPO_ROOT, 'docs', 'screenshots', 'task-3c');
const OUT_DIR = path.join(ROOT, PHASE);
const BEFORE_DIR = path.join(ROOT, 'before');

const PAGE_IDS = ['import', 'database', 'profile', 'comparison', 'gapmatrix', 'radar', 'states'] as const;
type ShotPage = (typeof PAGE_IDS)[number];

const SELECTED = (process.env.SHOT_PAGES ?? '')
  .split(',')
  .map((item) => item.trim())
  .filter((item): item is ShotPage => (PAGE_IDS as readonly string[]).includes(item));

function phasePage(page: ShotPage): boolean {
  return SELECTED.length === 0 || SELECTED.includes(page);
}

function skipPage(page: ShotPage): void {
  test.skip(!phasePage(page), `SHOT_PAGES excludes "${page}"`);
}

const VIEWPORTS = [
  { label: '1440x900', width: 1440, height: 900 },
  { label: '1920x1080', width: 1920, height: 1080 },
] as const;

const REAL_DB = process.env.PITCHLENS_SHOT_REAL_DB
  ? path.resolve(process.env.PITCHLENS_SHOT_REAL_DB)
  : path.join(REPO_ROOT, 'backend', 'var', 'real.db');
const DEMO_SOURCE = fs.existsSync(path.join(REPO_ROOT, 'backend', 'var', 'demo-desktop.db'))
  ? path.join(REPO_ROOT, 'backend', 'var', 'demo-desktop.db')
  : DEMO_DB;

interface Viewport {
  readonly label: string;
  readonly width: number;
  readonly height: number;
}

function pngSize(buffer: Buffer): { width: number; height: number } {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function writeShot(
  buffer: Buffer,
  name: string,
  viewport: Viewport,
  expectViewportSize = true,
): string {
  const { width, height } = pngSize(buffer);
  if (expectViewportSize && (width !== viewport.width || height !== viewport.height)) {
    throw new Error(
      `${name}: captured ${width}x${height}, expected ${viewport.width}x${viewport.height}`,
    );
  }
  if (!expectViewportSize && (width < 200 || height < 40)) {
    throw new Error(`${name}: element capture is suspiciously small (${width}x${height})`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const target = path.join(OUT_DIR, `${name}-${viewport.label}.png`);
  fs.writeFileSync(target, buffer);
  return target;
}

async function applyViewport(page: Page, session: CDPSession, viewport: Viewport): Promise<void> {
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await page.waitForTimeout(400);
  await page
    .locator('main')
    .evaluate((element) => element.scrollTo({ top: 0 }))
    .catch(() => undefined);
}

async function captureBoth(page: Page, session: CDPSession, baseName: string): Promise<void> {
  for (const viewport of VIEWPORTS) {
    await applyViewport(page, session, viewport);
    writeShot(await page.screenshot({ scale: 'css' }), baseName, viewport);
  }
}

async function captureElementBoth(
  page: Page,
  session: CDPSession,
  target: string | Locator,
  baseName: string,
): Promise<void> {
  for (const viewport of VIEWPORTS) {
    await applyViewport(page, session, viewport);
    const locator = typeof target === 'string' ? page.getByTestId(target) : target;
    await expect(locator.first()).toBeVisible({ timeout: 30_000 });
    writeShot(await locator.first().screenshot({ scale: 'css' }), baseName, viewport, false);
  }
}

/**
 * Freeze the renderer while a loading state is on screen. Playwright's own
 * screenshot waits for the page to settle, which would lose the skeleton, so we
 * pause the JS debugger and capture through CDP instead.
 */
async function captureLoading(
  page: Page,
  session: CDPSession,
  baseName: string,
  selector: string,
  minimum: number,
): Promise<void> {
  let seen = 0;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    seen = await page.evaluate(
      (value) => document.querySelectorAll(value).length,
      selector,
    );
    if (seen >= minimum) break;
    await page.waitForTimeout(20);
  }
  if (seen < minimum) throw new Error(`${baseName}: loading state never appeared (${selector})`);

  await session.send('Debugger.pause');
  try {
    for (const viewport of VIEWPORTS) {
      await applyViewport(page, session, viewport);
      await page.waitForTimeout(150);
      const shot = await session.send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: true,
      });
      writeShot(Buffer.from(shot.data, 'base64'), baseName, viewport);
    }
  } finally {
    await session.send('Debugger.resume').catch(() => undefined);
  }
}

async function openApp(dbPath: string) {
  const launched = await launchApp({ dbPath });
  const session = await launched.page.context().newCDPSession(launched.page);
  return { ...launched, session };
}

function skipWithoutRealDb(): void {
  test.skip(!fs.existsSync(REAL_DB), `real database not found: ${REAL_DB}`);
}

test.beforeAll(() => {
  // The before/ set is the pre-change baseline. Re-running it after the 3C
  // changes would silently replace the baseline with the new UI, so it is
  // frozen unless the marker is removed or an explicit override is set.
  const frozen = fs.existsSync(path.join(BEFORE_DIR, '.frozen'));
  if (PHASE === 'before' && frozen && process.env.SHOT_ALLOW_BEFORE_RESHOT !== '1') {
    throw new Error(
      'before/ is the frozen Task 3C baseline. Set SHOT_ALLOW_BEFORE_RESHOT=1 (or delete ' +
        'docs/screenshots/task-3c/before/.frozen) only if you intentionally re-shoot the baseline.',
    );
  }
  if (PHASE === 'after') {
    // The historical before/ baseline was removed from the public repo for
    // privacy reasons (an error screenshot contained a local absolute path).
    // after/ is now a standalone acceptance set; do not require before/.
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  // Only this run's pages are replaced; other pages keep their previous files.
  const prefixes = SELECTED.length === 0 ? PAGE_IDS : SELECTED;
  for (const file of fs.readdirSync(OUT_DIR)) {
    if (!file.endsWith('.png')) continue;
    if (prefixes.some((prefix) => file.startsWith(`${prefix}-`))) {
      fs.rmSync(path.join(OUT_DIR, file), { force: true });
    }
  }
});

test.describe('screenshots: Save Import页', () => {
  test('import · 默认概览（真实库）', async () => {
    skipPage('import');
    skipWithoutRealDb();
    const { page, session, close } = await openApp(REAL_DB);
    try {
      await expect(page.getByTestId('quality-field-registry-total')).toBeVisible({
        timeout: 60_000,
      });
      await expect(page.getByTestId('experimental-banner')).toBeVisible();
      await expect(page.getByTestId('nation-aggregate-note')).toBeVisible();
      await captureBoth(page, session, 'import-default');
      await captureElementBoth(page, session, 'quality-panel', 'import-quality-panel');
      await captureElementBoth(page, session, 'import-list-panel', 'import-list-panel');
    } finally {
      await close();
    }
  });

  test('import · 导入进行中与导入完成（新建库）', async () => {
    skipPage('import');
    test.skip(!fs.existsSync(REAL_SAVE), `real save not found: ${REAL_SAVE}`);
    const dbPath = freshDbPath('shots-import');
    const { page, session, app, close } = await openApp(dbPath);
    try {
      await queueOpenDialog(app, REAL_SAVE);
      await page.getByTestId('import-save').click();
      await expect(page.getByTestId('import-progress')).toBeVisible({ timeout: 120_000 });
      await captureBoth(page, session, 'import-progress');
      await captureElementBoth(page, session, 'import-progress', 'import-progress-panel');

      await expect(page.getByTestId('import-list').or(page.getByTestId('import-list-empty'))).toBeVisible({
        timeout: 300_000,
      });
      await expect(page.getByTestId('quality-field-registry-total')).toBeVisible({
        timeout: 300_000,
      });
      await captureBoth(page, session, 'import-result');
    } finally {
      await close();
    }
  });
});

test.describe('screenshots: 球员库页', () => {
  test('database · 默认、筛选、分页、空结果（真实库）', async () => {
    skipPage('database');
    skipWithoutRealDb();
    const { page, session, close } = await openApp(REAL_DB);
    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-table')).toBeVisible({ timeout: 90_000 });
      await captureBoth(page, session, 'database-default');
      await captureElementBoth(page, session, 'player-table', 'database-table');
      await captureElementBoth(page, session, 'filter-panel', 'database-filters');

      await page.getByTestId('player-search-input').fill('Haaland');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByTestId('player-row-29179063')).toBeVisible({ timeout: 60_000 });
      await captureBoth(page, session, 'database-filtered');

      await page.getByTestId('player-search-input').fill('');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByTestId('pager-label')).toContainText('第 1 /', { timeout: 60_000 });
      await page.getByTestId('pager-next').click();
      await expect(page.getByTestId('pager-label')).toContainText('第 2 /', { timeout: 60_000 });
      await captureBoth(page, session, 'database-paginated');

      await page.getByTestId('player-search-input').fill('zzzz-no-such-player');
      await page.getByTestId('apply-filters').click();
      await expect(page.getByTestId('database-empty')).toBeVisible({ timeout: 60_000 });
      await captureBoth(page, session, 'database-empty');
    } finally {
      await close();
    }
  });

  test('database · 加载骨架（真实库，节流渲染 + 暂停）', async () => {
    skipPage('database');
    skipWithoutRealDb();
    const { page, session, close } = await openApp(REAL_DB);
    try {
      // The nav button is disabled until the import list is ready; a click on a
      // disabled button would silently do nothing.
      await expect(page.getByTestId('nav-database')).toBeEnabled({ timeout: 90_000 });
      // Enable the debugger before throttling: `Debugger.enable` itself is slow
      // under CPU throttling and would let the skeleton disappear first.
      await session.send('Debugger.enable');
      await session.send('Emulation.setCPUThrottlingRate', { rate: 10 });
      await page.evaluate(() => {
        document.querySelector<HTMLElement>('[data-testid="nav-database"]')?.click();
      });
      await captureLoading(page, session, 'database-loading', '[data-testid="database-loading"]', 1);
    } finally {
      await close();
    }
  });
});

test.describe('screenshots: 球员详情页', () => {
  test('profile · verified 球员（真实库 Haaland）', async () => {
    skipPage('profile');
    skipWithoutRealDb();
    const { page, session, close } = await openApp(REAL_DB);
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('player-row-29179063').click();
      await expect(page.getByTestId('profile-name')).toContainText('Erling Haaland', {
        timeout: 90_000,
      });
      await expect(page.getByTestId('ability-ca')).toHaveAttribute('data-status', 'verified');
      await captureBoth(page, session, 'profile-verified');
      await captureElementBoth(page, session, 'attribute-group-technical', 'profile-attributes-technical');
      await captureElementBoth(page, session, 'attribute-group-mental', 'profile-attributes-mental');
    } finally {
      await close();
    }
  });

  test('profile · unconfirmed CA/PA（demo 实验导入）', async () => {
    skipPage('profile');
    const { page, session, close } = await openApp(DEMO_SOURCE);
    try {
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await page.getByTestId('nav-database').click();
      // The demo experimental import has 60 players; search by UID substring so the
      // target row is on page 1 regardless of the CA ordering.
      await page.getByTestId('player-search-input').fill('800001');
      await page.getByTestId('apply-filters').click();
      await page.getByTestId('player-row-800001').click();
      await expect(page.getByTestId('profile-name')).toBeVisible({ timeout: 90_000 });
      await expect(page.getByTestId('ability-ca')).toHaveAttribute('data-status', 'unconfirmed');
      await captureBoth(page, session, 'profile-unconfirmed');
    } finally {
      await close();
    }
  });

  test('profile · missing 属性（demo Prospect）', async () => {
    skipPage('profile');
    const { page, session, close } = await openApp(DEMO_SOURCE);
    try {
      await page.getByTestId('active-import-select').selectOption('demo-known-import');
      await page.getByTestId('nav-database').click();
      await page.getByTestId('player-row-900005').click();
      await expect(page.getByTestId('attr-row-finishing')).toHaveAttribute('data-status', 'missing', {
        timeout: 90_000,
      });
      await captureBoth(page, session, 'profile-missing');
      await captureElementBoth(page, session, 'attribute-group-technical', 'profile-attributes-missing');
    } finally {
      await close();
    }
  });
});

async function addComparisonPlayers(page: Page, uids: number[]): Promise<void> {
  for (const uid of uids) {
    await expect(page.getByTestId(`compare-add-${uid}`)).toBeVisible({ timeout: 90_000 });
    await page.getByTestId(`compare-add-${uid}`).click();
    await expect(page.getByTestId(`compare-card-${uid}`)).toBeVisible({ timeout: 60_000 });
  }
}

/** Adds players by UID search so the selection is independent of CA ordering. */
async function addComparisonPlayersByUid(page: Page, uids: number[]): Promise<void> {
  for (const uid of uids) {
    await page.getByTestId('compare-search-input').fill(String(uid));
    await expect(page.getByTestId(`compare-search-result-${uid}`)).toBeVisible({
      timeout: 90_000,
    });
    await page.getByTestId(`compare-add-${uid}`).click();
    await expect(page.getByTestId(`compare-card-${uid}`)).toBeVisible({ timeout: 60_000 });
  }
}

async function openComparisonReal(page: Page): Promise<void> {
  await page.getByTestId('nav-compare').click();
  await expect(page.getByTestId('comparison-page')).toBeVisible({ timeout: 60_000 });
}

test.describe('screenshots: 球员比较页', () => {
  test('comparison · 空选择与两名球员（真实库）', async () => {
    skipPage('comparison');
    skipWithoutRealDb();
    const { page, session, close } = await openApp(REAL_DB);
    try {
      await openComparisonReal(page);
      await captureBoth(page, session, 'comparison-empty');

      await addComparisonPlayers(page, [29179063, 29232921]);
      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible({ timeout: 90_000 });
      await expect(page.getByTestId('compare-gap-matrix')).toBeVisible({ timeout: 60_000 });
      await captureBoth(page, session, 'comparison-two');
      await captureElementBoth(page, session, 'compare-selected-cards', 'comparison-cards-two');
    } finally {
      await close();
    }
  });

  test('comparison · 六名球员上限（真实库）', async () => {
    skipPage('comparison');
    skipWithoutRealDb();
    const { page, session, close } = await openApp(REAL_DB);
    try {
      await openComparisonReal(page);
      for (let index = 0; index < 6; index += 1) {
        await page.locator('[data-testid^="compare-add-"]:not([disabled])').first().click();
        await page.waitForTimeout(350);
      }
      await expect(page.getByTestId('compare-picker-count')).toContainText('6/6', {
        timeout: 60_000,
      });
      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible({ timeout: 90_000 });
      await captureBoth(page, session, 'comparison-six');
      await captureElementBoth(page, session, 'compare-selected-cards', 'comparison-cards-six');
    } finally {
      await close();
    }
  });

  test('comparison · 保存比较方案（真实库，随后清理）', async () => {
    skipPage('comparison');
    skipWithoutRealDb();
    const presetName = `Task 3C preset ${Date.now()}`;
    const { page, session, close } = await openApp(REAL_DB);
    try {
      await openComparisonReal(page);
      await addComparisonPlayers(page, [29179063, 29232921]);
      await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible({ timeout: 90_000 });
      await page.getByTestId('preset-name').fill(presetName);
      await page.getByTestId('preset-save').click();
      const row = page.locator('[data-testid^="preset-row-"]').filter({ hasText: presetName });
      await expect(row).toBeVisible({ timeout: 60_000 });
      await captureBoth(page, session, 'comparison-preset-saved');
      await captureElementBoth(page, session, 'preset-bar', 'comparison-preset-bar');

      const presetId = ((await row.getAttribute('data-testid')) ?? '').replace('preset-row-', '');
      if (presetId) {
        await page.getByTestId(`preset-delete-${presetId}`).click();
        await page.getByTestId(`preset-delete-confirm-${presetId}`).click();
        await expect(row).toHaveCount(0);
      }
    } finally {
      await close();
    }
  });

  test('comparison · missing 属性（demo Prospect）', async () => {
    skipPage('comparison');
    const { page, session, close } = await openApp(DEMO_SOURCE);
    try {
      await page.getByTestId('active-import-select').selectOption('demo-known-import');
      await openComparisonReal(page);
      await page.getByTestId('compare-search-input').fill('Demo');
      await expect(page.getByTestId('compare-search-total')).toContainText('命中 5 名', {
        timeout: 60_000,
      });
      await addComparisonPlayers(page, [900005, 900002]);
      await expect(page.getByTestId('compare-radar-skipped')).toBeVisible({ timeout: 60_000 });
      await captureBoth(page, session, 'comparison-missing');
    } finally {
      await close();
    }
  });

  test('comparison · unconfirmed CA/PA（demo 实验导入）', async () => {
    skipPage('comparison');
    const { page, session, close } = await openApp(DEMO_SOURCE);
    try {
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await openComparisonReal(page);
      await addComparisonPlayersByUid(page, [800001, 800002]);
      await expect(page.getByTestId('compare-honesty')).toBeVisible({ timeout: 60_000 });
      await captureBoth(page, session, 'comparison-unconfirmed');
    } finally {
      await close();
    }
  });
});

async function openGapMatrix(page: Page, uids: number[], demoImport?: string): Promise<void> {
  if (demoImport) {
    await page.getByTestId('active-import-select').selectOption(demoImport);
    await openComparisonReal(page);
  } else {
    await openComparisonReal(page);
  }
  await addComparisonPlayers(page, uids);
  await expect(page.getByTestId('compare-gap-matrix')).toBeVisible({ timeout: 90_000 });
}

async function switchThemeFromCompare(page: Page, theme: 'light' | 'dark'): Promise<void> {
  if ((await page.locator('html').getAttribute('data-theme')) === theme) return;
  if (theme !== 'dark') {
    throw new Error('switchThemeFromCompare only supports light → dark without leaving the page');
  }
  // Use the topbar control rather than visiting settings: navigating away
  // would unmount the comparison page and clear its local selection.
  await page.locator('button[title^="切换主题"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
}

async function ensureLightTheme(page: Page): Promise<void> {
  // Always select the explicit light preference. The effective `data-theme`
  // may already be light because the saved preference is "system"; clicking
  // the topbar once from "system" would only switch to light, not to dark.
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('settings-theme-light').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
}

test.describe('screenshots: 属性差距矩阵与位置评分', () => {
  test('gapmatrix · 两名球员、亮暗与位置评分（真实库）', async () => {
    skipPage('gapmatrix');
    skipWithoutRealDb();
    const { page, session, close } = await openApp(REAL_DB);
    try {
      await ensureLightTheme(page);
      await openGapMatrix(page, [29179063, 29232921]);
      await expect(page.getByTestId('compare-heatmap')).toHaveCount(0);
      await captureElementBoth(page, session, 'compare-gap-matrix', 'gapmatrix-two-light');
      await captureElementBoth(page, session, 'position-scores', 'position-scores-light');
      await captureBoth(page, session, 'comparison-gapmatrix-light');

      await switchThemeFromCompare(page, 'dark');
      await expect(page.getByTestId('gap-marker-passing-29232921')).toBeVisible({ timeout: 60_000 });
      await captureElementBoth(page, session, 'compare-gap-matrix', 'gapmatrix-two-dark');
      await captureElementBoth(page, session, 'position-scores', 'position-scores-dark');
      await captureBoth(page, session, 'comparison-gapmatrix-dark');
    } finally {
      await close();
    }
  });

  test('gapmatrix · missing 不画在轴上（demo）', async () => {
    skipPage('gapmatrix');
    const { page, session, close } = await openApp(DEMO_SOURCE);
    try {
      await ensureLightTheme(page);
      await openGapMatrix(page, [900005, 900002], 'demo-known-import');
      await expect(page.getByTestId('gap-value-finishing-900005')).toHaveAttribute('data-status', 'missing', {
        timeout: 60_000,
      });
      await page.getByTestId('gap-row-finishing').focus();
      await captureElementBoth(page, session, 'compare-gap-matrix', 'gapmatrix-missing-light');
      await switchThemeFromCompare(page, 'dark');
      await captureElementBoth(page, session, 'compare-gap-matrix', 'gapmatrix-missing-dark');
    } finally {
      await close();
    }
  });

  test('gapmatrix · unconfirmed 虚线空心标记（demo 实验导入）', async () => {
    skipPage('gapmatrix');
    const { page, session, close } = await openApp(DEMO_SOURCE);
    try {
      await ensureLightTheme(page);
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await openComparisonReal(page);
      // 800001 carries the per-entity unconfirmed attributes seeded for the demo.
      await addComparisonPlayersByUid(page, [800001, 800002]);
      await expect(page.getByTestId('compare-gap-matrix')).toBeVisible({ timeout: 90_000 });
      await expect(page.getByTestId('gap-marker-passing-800001')).toHaveAttribute('data-status', 'unconfirmed', {
        timeout: 60_000,
      });
      await page.getByTestId('gap-row-passing').focus();
      await captureElementBoth(page, session, 'compare-gap-matrix', 'gapmatrix-unconfirmed-light');
      await switchThemeFromCompare(page, 'dark');
      await captureElementBoth(page, session, 'compare-gap-matrix', 'gapmatrix-unconfirmed-dark');
    } finally {
      await close();
    }
  });
});

test.describe('screenshots: 雷达图', () => {
  test('radar · 两名与六名球员（真实库）', async () => {
    skipPage('radar');
    skipWithoutRealDb();
    const { page, session, close } = await openApp(REAL_DB);
    try {
      await openComparisonReal(page);
      await addComparisonPlayers(page, [29179063, 29232921]);
      await expect(page.getByTestId('compare-radar')).toBeVisible({ timeout: 90_000 });
      await captureElementBoth(page, session, 'compare-radar-panel', 'radar-two-panel');
      await captureElementBoth(page, session, 'compare-radar', 'radar-two');

      for (let index = 0; index < 4; index += 1) {
        await page.locator('[data-testid^="compare-add-"]:not([disabled])').first().click();
        await page.waitForTimeout(350);
      }
      await expect(page.getByTestId('compare-picker-count')).toContainText('6/6', {
        timeout: 60_000,
      });
      await expect(page.getByTestId('compare-radar')).toBeVisible({ timeout: 90_000 });
      await captureElementBoth(page, session, 'compare-radar', 'radar-six');
    } finally {
      await close();
    }
  });
});

test.describe('screenshots: 通用状态', () => {
  test('states · 空库：导入空态（新建库）', async () => {
    skipPage('states');
    const dbPath = freshDbPath('shots-empty');
    const { page, session, close } = await openApp(dbPath);
    try {
      await expect(page.getByTestId('import-empty-state')).toBeVisible({ timeout: 90_000 });
      await captureBoth(page, session, 'state-empty-import');
      // Without an import the database/compare entries stay disabled, so those
      // pages have no reachable empty state of their own (documented in INDEX.md).
      await expect(page.getByTestId('nav-database')).toBeDisabled();
      await expect(page.getByTestId('nav-compare')).toBeDisabled();
    } finally {
      await close();
    }
  });

  test('states · 侧车启动失败（损坏的数据库文件）', async () => {
    skipPage('states');
    const dbPath = path.join(path.dirname(freshDbPath('broken')), 'shots-broken.db');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.writeFileSync(dbPath, 'this is not a sqlite database\n');
    const { page, session, close } = await openApp(dbPath);
    try {
      const errorPanel = page.getByTestId('import-list-error');
      await expect(errorPanel).toBeVisible({ timeout: 120_000 });
      await expect(errorPanel).not.toContainText('Traceback');
      await expect(errorPanel).not.toContainText('sqlalchemy');
      await captureBoth(page, session, 'state-error');
      await captureElementBoth(page, session, errorPanel, 'state-error-panel');
    } finally {
      await close();
    }
  });
});
