import { expect, test, type CDPSession, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, launchApp } from './e2e/helpers';

/**
 * Task 4 acceptance captures. Uses only the synthetic six-player + 60-player
 * seeded demo database, so no real save or personal path is part of the output.
 *
 * Run: pnpm exec playwright test --project=screenshots tests/task4-screenshots.spec.ts
 */
const OUT_DIR = path.join(REPO_ROOT, 'docs', 'screenshots', 'task-4-v2');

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

function writeShot(buffer: Buffer, name: string, viewport?: Viewport): string {
  const { width, height } = pngSize(buffer);
  if (viewport && (width !== viewport.width || height !== viewport.height)) {
    throw new Error(`${name}: captured ${width}x${height}, expected ${viewport.width}x${viewport.height}`);
  }
  if (!viewport && (width < 200 || height < 80)) {
    throw new Error(`${name}: suspiciously small element capture ${width}x${height}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const target = path.join(OUT_DIR, `${name}.png`);
  fs.writeFileSync(target, buffer);
  return target;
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
  await page.getByTestId('nav-import').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.getByTestId('quality-field-registry-total')).toContainText('86');
}

test.describe('Task 4 screenshots · import page V2', () => {
  test('import overview and records at 4 desktop resolutions in light and dark', async () => {
    const { page, close } = await launchApp();
    try {
      const session = await page.context().newCDPSession(page);
      for (const theme of ['light', 'dark'] as const) {
        await chooseTheme(page, theme);
        for (const viewport of VIEWPORTS) {
          await setViewport(page, session, viewport);
          await expect(page.getByTestId('import-overview')).toBeVisible();
          await expect(page.getByTestId('quality-panel')).toBeVisible();
          await expect(page.getByTestId('import-list-panel')).toBeVisible();
          await assertNoHorizontalOverflow(page, `import-${theme}-${viewport.label}`);
          writeShot(
            await page.screenshot({ scale: 'css' }),
            `import-${theme}-${viewport.label}`,
            viewport,
          );
          // The page scrolls inside <main>. Capture the lower half as its own
          // viewport screenshot instead of an element shot clipped at the fold.
          await page.getByTestId('import-list-panel').scrollIntoViewIfNeeded();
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
          await page
            .locator('main')
            .evaluate((element) => element.scrollTo({ top: 0 }));
        }
      }
    } finally {
      await close();
    }
  });

  test('opened quality field details in light and dark', async () => {
    const { page, close } = await launchApp();
    try {
      const session = await page.context().newCDPSession(page);
      for (const theme of ['light', 'dark'] as const) {
        await chooseTheme(page, theme);
        const viewport = VIEWPORTS[1];
        await setViewport(page, session, viewport);
        await page.getByTestId('quality-unconfirmed').click();
        const details = page.getByTestId('quality-field-details');
        await expect(details).toBeVisible();
        await expect(page.getByTestId('quality-field-row')).toHaveCount(8);
        await expect(details).toContainText('未确认');
        await expect(details.locator('tbody')).not.toContainText('已验证');
        await details.scrollIntoViewIfNeeded();
        await assertNoHorizontalOverflow(page, `quality-details-${theme}`);
        writeShot(
          await page.screenshot({ scale: 'css' }),
          `import-quality-details-${theme}-1440x900`,
          viewport,
        );
        writeShot(
          await page.getByTestId('quality-panel').screenshot({ scale: 'css' }),
          `import-quality-panel-${theme}-1440x900`,
        );
        await page.getByTestId('quality-details-close').click();
        await expect(details).toHaveCount(0);
      }
    } finally {
      await close();
    }
  });
});
