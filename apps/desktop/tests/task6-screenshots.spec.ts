import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, launchApp } from './e2e/helpers';

/**
 * Task 6 final acceptance screenshots.
 *
 * Uses only the synthetic demo database. Every viewport screenshot is captured
 * after a CDP metrics override, checked for overflow outside the page's own
 * scroll container, and written with its pixel dimensions in the filename.
 *
 * Run: pnpm exec playwright test --project=screenshots tests/task6-screenshots.spec.ts
 */
const OUT_DIR = path.join(REPO_ROOT, 'docs', 'screenshots', 'task-6-final');

const VIEWPORTS = [
  { label: '1280x800', width: 1280, height: 800 },
  { label: '1440x900', width: 1440, height: 900 },
  { label: '1600x900', width: 1600, height: 900 },
  { label: '1920x1080', width: 1920, height: 1080 },
] as const;

type Viewport = (typeof VIEWPORTS)[number];

function pngSize(buffer: Buffer): { width: number; height: number } {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function writeShot(buffer: Buffer, name: string, viewport?: Viewport): void {
  const { width, height } = pngSize(buffer);
  if (viewport && (width !== viewport.width || height !== viewport.height)) {
    throw new Error(`${name}: captured ${width}x${height}, expected ${viewport.width}x${viewport.height}`);
  }
  if (!viewport && (width < 200 || height < 80)) {
    throw new Error(`${name}: suspiciously small element capture ${width}x${height}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), buffer);
}

async function setViewport(page: Page, session: CDPSession, viewport: Viewport): Promise<void> {
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await page.waitForTimeout(350);
  await page
    .locator('main')
    .evaluate((element) => element.scrollTo({ top: 0 }))
    .catch(() => undefined);
}

async function assertNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const metrics = await page.evaluate(() => {
    const main = document.querySelector('main');
    return {
      documentClient: document.documentElement.clientWidth,
      documentScroll: document.documentElement.scrollWidth,
      bodyScroll: document.body.scrollWidth,
      innerWidth: window.innerWidth,
      mainClient: main?.clientWidth ?? 0,
      mainScroll: main?.scrollWidth ?? 0,
    };
  });
  expect(metrics.documentScroll, `${label}: document horizontal overflow`)
    .toBeLessThanOrEqual(metrics.documentClient + 1);
  expect(metrics.bodyScroll, `${label}: body horizontal overflow`)
    .toBeLessThanOrEqual(metrics.innerWidth + 1);
  expect(metrics.mainScroll, `${label}: main horizontal overflow`)
    .toBeLessThanOrEqual(metrics.mainClient + 1);
}

async function chooseTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.getByTestId('nav-settings').click();
  await page.getByTestId(`settings-theme-${theme}`).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

async function openDemoImport(page: Page): Promise<void> {
  await page.getByTestId('nav-import').click();
  await expect(page.getByTestId('active-import-select')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('active-import-select').selectOption('demo-known-import');
  await expect(page.getByTestId('import-overview')).toContainText('demo-known.fm', { timeout: 30_000 });
  await expect(page.getByTestId('quality-field-registry-total')).toContainText('86');
  await expect(page.locator('html')).toHaveAttribute('data-theme', /light|dark/);
}

async function addPlayer(page: Page, uid: number): Promise<void> {
  await page.getByTestId('compare-search-input').fill(String(uid));
  await expect(page.getByTestId(`compare-search-result-${uid}`)).toBeVisible({ timeout: 60_000 });
  await page.getByTestId(`compare-add-${uid}`).click();
  await expect(page.getByTestId(`compare-card-${uid}`)).toBeVisible({ timeout: 60_000 });
}

async function captureElement(
  page: Page,
  target: Locator,
  name: string,
  label: string,
): Promise<void> {
  await expect(target).toBeVisible({ timeout: 60_000 });
  await target.scrollIntoViewIfNeeded();
  writeShot(await target.screenshot({ scale: 'css' }), name);
  await assertNoHorizontalOverflow(page, label);
}

/** Scroll a section to the top of <main> and capture the real viewport. */
async function captureSection(
  page: Page,
  viewport: Viewport,
  testId: string,
  name: string,
): Promise<void> {
  const target = page.getByTestId(testId);
  await expect(target).toBeVisible({ timeout: 60_000 });
  await page.locator('main').evaluate((element, selector) => {
    const section = element.querySelector(`[data-testid="${selector}"]`);
    if (section instanceof HTMLElement) {
      const mainRect = element.getBoundingClientRect();
      const sectionRect = section.getBoundingClientRect();
      element.scrollTop += sectionRect.top - mainRect.top - 12;
    }
  }, testId);
  await page.waitForTimeout(250);
  await assertNoHorizontalOverflow(page, name);
  writeShot(await page.screenshot({ scale: 'css' }), name, viewport);
}

test.beforeAll(() => {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
});

test.describe('Task 6 screenshots · final v1.2 UI', () => {
  test('import, database, comparison, position scores and gap matrix at four desktop resolutions in light and dark', async () => {
    test.setTimeout(600_000);
    const { page, close } = await launchApp();
    try {
      const session = await page.context().newCDPSession(page);
      for (const theme of ['light', 'dark'] as const) {
        await chooseTheme(page, theme);
        await openDemoImport(page);

        // 1. Save Import: top overview and the lower import-records section, as two
        // viewport screenshots (the page scrolls inside <main>, not the document).
        for (const viewport of VIEWPORTS) {
          await setViewport(page, session, viewport);
          await assertNoHorizontalOverflow(page, `import-${theme}-${viewport.label}`);
          writeShot(
            await page.screenshot({ scale: 'css' }),
            `import-${theme}-${viewport.label}`,
            viewport,
          );
          await page
            .locator('main')
            .evaluate((element) => {
              const panel = element.querySelector('[data-testid="import-list-panel"]');
              if (panel && element instanceof HTMLElement) {
                const mainRect = element.getBoundingClientRect();
                const panelRect = panel.getBoundingClientRect();
                element.scrollTop += panelRect.top - mainRect.top - 12;
              }
            });
          await page.waitForTimeout(200);
          await assertNoHorizontalOverflow(page, `import-records-${theme}-${viewport.label}`);
          writeShot(
            await page.screenshot({ scale: 'css' }),
            `import-records-${theme}-${viewport.label}`,
            viewport,
          );
        }

        // 2. Player database.
        await page.getByTestId('nav-database').click();
        await expect(page.getByTestId('player-row-900001')).toBeVisible({ timeout: 60_000 });
        for (const viewport of VIEWPORTS) {
          await setViewport(page, session, viewport);
          await assertNoHorizontalOverflow(page, `database-${theme}-${viewport.label}`);
          writeShot(
            await page.screenshot({ scale: 'css' }),
            `database-${theme}-${viewport.label}`,
            viewport,
          );
        }

        // 3. Comparison: two players from the known import. The selected UIDs are
        // intentionally fixed seed data, not a user save or a generated identity.
        await page.getByTestId('nav-compare').click();
        await expect(page.getByTestId('comparison-page')).toBeVisible({ timeout: 60_000 });
        await addPlayer(page, 900001);
        await addPlayer(page, 900002);
        await expect(page.getByTestId('compare-attribute-matrix')).toBeVisible({ timeout: 90_000 });
        await expect(page.getByTestId('compare-gap-matrix')).toBeVisible({ timeout: 60_000 });

        for (const viewport of VIEWPORTS) {
          await setViewport(page, session, viewport);
          await assertNoHorizontalOverflow(page, `compare-${theme}-${viewport.label}`);
          writeShot(
            await page.screenshot({ scale: 'css' }),
            `compare-${theme}-${viewport.label}`,
            viewport,
          );
          await captureSection(
            page,
            viewport,
            'position-scores',
            `position-scores-${theme}-${viewport.label}`,
          );
          await setViewport(page, session, viewport);
          await captureSection(
            page,
            viewport,
            'compare-gap-matrix',
            `gap-matrix-${theme}-${viewport.label}`,
          );
          if (viewport.label === '1440x900') {
            await captureElement(
              page,
              page.getByTestId('compare-radar'),
              `radar-${theme}-1440x900`,
              `radar-${theme}-1440x900`,
            );
            await captureElement(
              page,
              page.getByTestId('compare-role-chart'),
              `role-chart-${theme}-1440x900`,
              `role-chart-${theme}-1440x900`,
            );
          }
        }
      }
    } finally {
      await close();
    }
  });
});
