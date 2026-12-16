import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_ROOT,
  REPO_ROOT,
  freshDbPath,
  launchApp,
  type LaunchedApp,
} from './helpers';

/**
 * MOCK DATA: every test seeds its own SQLite database so destructive actions
 * cannot leak into the shared demo DB used by the other mock specs.
 *
 * The two synthetic imports are:
 *   demo-known-import         demo-known.fm          5 players   (ready, known build)
 *   demo-experimental-import  demo-experimental.fm  60 players   (ready, experimental build)
 */
const KNOWN = 'demo-known-import';
const EXPERIMENTAL = 'demo-experimental-import';

function seedFreshDb(name: string): string {
  const dbPath = freshDbPath(name);
  const python = path.join(REPO_ROOT, 'backend', '.venv', 'Scripts', 'python.exe');
  const seed = path.join(APP_ROOT, 'scripts', 'seed_demo_db.py');
  execFileSync(python, [seed, '--db', dbPath], {
    cwd: REPO_ROOT,
    stdio: 'ignore',
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
  });
  return dbPath;
}

function removeDb(dbPath: string): void {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.rmSync(`${dbPath}${suffix}`, { force: true });
    } catch {
      // Windows may hold a SQLite handle briefly after the process exits.
    }
  }
}

async function openFreshApp(name: string): Promise<LaunchedApp & { dbPath: string }> {
  const dbPath = seedFreshDb(name);
  const launched = await launchApp({ dbPath });
  return { ...launched, dbPath };
}

test.describe('[mock] Import record deletion', () => {
  test('cancel and Escape leave a non-current import untouched; confirm deletes only that dataset', async () => {
    const app = await openFreshApp('delete-nonactive');
    const { page } = app;
    try {
      await expect(page.getByTestId('active-import-select')).toHaveValue(KNOWN);
      await expect(page.getByTestId(`import-row-${EXPERIMENTAL}`)).toBeVisible();

      const experimentalDelete = page.getByTestId(`import-delete-${EXPERIMENTAL}`);
      await experimentalDelete.click();
      const dialog = page.getByTestId('delete-import-dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText('删除导入记录？');
      await expect(dialog).toContainText('60 名球员');
      await expect(dialog).toContainText('8 家俱乐部');
      await expect(dialog).toContainText('不会删除原始 FM 存档');
      await expect(dialog).toContainText('当前选中的导入不受影响');

      // Cancel: no state change, dialog closes and focus returns to the row action.
      await page.getByTestId('delete-import-cancel').click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByTestId(`import-row-${EXPERIMENTAL}`)).toBeVisible();
      await expect(page.getByTestId('import-list-count')).toContainText('2 个导入');

      // Escape is the same no-op path.
      await experimentalDelete.click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(page.getByTestId('import-list-count')).toContainText('2 个导入');
      await expect(page.getByTestId(`import-row-${EXPERIMENTAL}`)).toBeVisible();

      // Confirm: only the non-current, experimental dataset goes away.
      await experimentalDelete.click();
      await page.getByTestId('delete-import-confirm').click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByTestId(`import-row-${EXPERIMENTAL}`)).toHaveCount(0);
      await expect(page.getByTestId('import-list-count')).toContainText('1 个导入');
      await expect(page.getByTestId('active-import-select')).toHaveValue(KNOWN);
      await expect(page.getByTestId('import-overview-stats')).toContainText('5');
      await expect(page.getByTestId('import-overview-stats')).not.toContainText('60');

      // Refresh from the backend rather than trusting the optimistic list.
      await page.getByTestId('refresh-imports').click();
      await expect(page.getByTestId(`import-row-${EXPERIMENTAL}`)).toHaveCount(0);
      await expect(page.getByTestId('import-list-count')).toContainText('1 个导入');

      // The remaining query still returns the current import's players.
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();
      await expect(page.getByTestId('pager-label')).toContainText('第 1 / 1 页');
      await expect(page.locator('[data-testid^="player-row-"]')).toHaveCount(5);
    } finally {
      await app.close();
      removeDb(app.dbPath);
    }
  });

  test('deleting the current import switches to the remaining import and refreshes summary and query', async () => {
    const app = await openFreshApp('delete-active');
    const { page } = app;
    try {
      await expect(page.getByTestId('active-import-select')).toHaveValue(KNOWN);
      await page.getByTestId(`import-delete-${KNOWN}`).click();
      const dialog = page.getByTestId('delete-import-dialog');
      await expect(dialog).toContainText('这是当前导入');
      await expect(dialog).toContainText('demo-experimental.fm');
      await expect(dialog).toContainText('5 名球员');
      await page.getByTestId('delete-import-confirm').click();
      await expect(dialog).toHaveCount(0);

      // The shell moved to the other import before/in lockstep with the delete.
      await expect(page.getByTestId('active-import-select')).toHaveValue(EXPERIMENTAL);
      await expect(page.getByTestId(`import-row-${KNOWN}`)).toHaveCount(0);
      await expect(page.getByTestId('import-list-count')).toContainText('1 个导入');
      await expect(page.getByTestId(`import-row-${EXPERIMENTAL}`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      // Overview, quality and the selected export all belong to the replacement.
      await expect(page.getByTestId('import-overview-stats')).toContainText('60');
      await expect(page.getByTestId('import-overview-meta')).toContainText('实验性 build');
      await expect(page.getByTestId('quality-verified')).toContainText('59');
      await expect(page.getByTestId('quality-unconfirmed')).toContainText('26');

      await page.getByTestId('refresh-imports').click();
      await expect(page.getByTestId('active-import-select')).toHaveValue(EXPERIMENTAL);
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('pager-label')).toContainText('第 1 / 2 页');
      await expect(page.locator('[data-testid^="player-row-"]').first()).toHaveAttribute(
        'data-testid',
        /^player-row-800/,
      );
      await expect(page.getByTestId('player-row-900001')).toHaveCount(0);
    } finally {
      await app.close();
      removeDb(app.dbPath);
    }
  });

  test('the last remaining import cannot be deleted', async () => {
    const app = await openFreshApp('delete-last');
    const { page } = app;
    try {
      await page.getByTestId(`import-delete-${EXPERIMENTAL}`).click();
      await page.getByTestId('delete-import-confirm').click();
      await expect(page.getByTestId('import-list-count')).toContainText('1 个导入');
      await expect(page.getByTestId('active-import-select')).toHaveValue(KNOWN);

      const lastDelete = page.getByTestId(`import-delete-${KNOWN}`);
      await expect(lastDelete).toBeDisabled();
      await expect(lastDelete).toHaveAttribute('title', '最后一个导入记录不可删除');
      await expect(lastDelete).toHaveAttribute('aria-label', /最后一个导入记录不可删除/);
      await expect(page.getByTestId(`import-row-${KNOWN}`)).toBeVisible();
      await expect(page.getByTestId('import-list-count')).toContainText('1 个导入');
    } finally {
      await app.close();
      removeDb(app.dbPath);
    }
  });

});
