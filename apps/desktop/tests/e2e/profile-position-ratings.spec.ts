import { expect, test } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import { DEMO_DB, freshDbPath, launchApp } from './helpers';

/**
 * MOCK DATA: these specs clone the seeded demo database. The first fixture
 * clears the raw game position ratings for one player to mimic FM27 saves,
 * where fmsave does not publish them; it is a UI fixture, not real evidence.
 * The second spec leaves the seeded values in place to prove that present raw
 * ratings are still shown.
 */
const KNOWN_IMPORT = 'demo-known-import';
const PLAYER_UID = 900001;

function prepareMissingRatingsDb(): string {
  const target = freshDbPath('profile-missing-ratings');
  const source = new DatabaseSync(DEMO_DB, { readOnly: true });
  try {
    source.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
  } finally {
    source.close();
  }
  const db = new DatabaseSync(target);
  try {
    const row = db
      .prepare(
        'SELECT positions_json FROM save_player_snapshots WHERE save_import_id = ? AND player_uid = ?',
      )
      .get(KNOWN_IMPORT, PLAYER_UID) as { positions_json: string } | undefined;
    if (!row) throw new Error('seeded demo player is missing');
    const positions = JSON.parse(row.positions_json) as {
      ratings?: Record<string, number | null>;
    };
    const codes = Object.keys(positions.ratings ?? {});
    if (codes.length !== 15) throw new Error(`expected 15 raw ratings, got ${codes.length}`);
    for (const code of codes) positions.ratings![code] = null;
    db.prepare(
      'UPDATE save_player_snapshots SET positions_json = ? WHERE save_import_id = ? AND player_uid = ?',
    ).run(JSON.stringify(positions), KNOWN_IMPORT, PLAYER_UID);
  } finally {
    db.close();
  }
  return target;
}

test.describe('[mock] player profile raw position ratings', () => {
  test('missing raw ratings are not repeated in the positions card; computed scores and missing counts stay', async () => {
    test.setTimeout(180_000);
    const dbPath = prepareMissingRatingsDb();
    const { page, close } = await launchApp({ dbPath });
    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();
      await page.getByTestId('player-row-900001').click();
      await expect(page.getByTestId('profile-name')).toHaveText('Demo Anchor');

      // The backend-computed position scores already cover position ratings.
      const scores = page
        .getByTestId('position-scores-grid')
        .locator('[data-testid^="position-score-"]');
      await expect(scores).toHaveCount(15);
      await expect(scores.first()).toHaveAttribute('data-status', 'verified');

      // Only the four position identity fields remain; no "评分 …" placeholders.
      const positions = page.getByTestId('profile-positions');
      await expect(positions).toContainText('4 个位置字段');
      await expect(positions.locator('[data-testid^="position-row-"]')).toHaveCount(4);
      for (const key of ['primary_position', 'group', 'natural', 'accomplished']) {
        await expect(positions.getByTestId(`position-row-${key}`)).toBeVisible();
      }
      await expect(positions.getByTestId('position-row-rating.GK')).toHaveCount(0);
      await expect(positions).not.toContainText('评分');

      // The duplicate missing-field chips are hidden too. Genuine missing data
      // (the seeded demo player's contract expiry) is still listed.
      await expect(page.getByTestId('profile-hidden-rating-note')).toBeVisible();
      await expect(page.getByTestId('profile-missing-fields')).toContainText('缺失字段（1）');
      await expect(page.getByTestId('profile-missing-fields')).toContainText('合同到期');
      await expect(page.getByTestId('profile-missing-fields').locator('span.chip')).toHaveCount(1);
      await expect(page.getByText('缺失字段（16）')).toHaveCount(0);
      await expect(
        page.locator('main span.chip').filter({ hasText: /^位置评分 / }),
      ).toHaveCount(0);

      // Hiding the duplicate display does not change the backend four-state
      // accounting: the 15 missing raw ratings still count as missing there.
      await expect(page.getByTestId('profile-quality-missing')).toHaveText('16');
    } finally {
      await close();
    }
  });

  test('present raw ratings are still shown alongside the computed scores', async () => {
    test.setTimeout(180_000);
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();
      await page.getByTestId('player-row-900001').click();
      await expect(page.getByTestId('profile-name')).toHaveText('Demo Anchor');
      await expect(page.getByTestId('position-scores')).toBeVisible();

      const positions = page.getByTestId('profile-positions');
      await expect(positions).toContainText('19 个位置字段');
      await expect(positions.locator('[data-testid^="position-row-"]')).toHaveCount(19);
      await expect(positions.getByTestId('position-row-rating.GK')).toBeVisible();
      await expect(positions.getByTestId('position-row-rating.GK')).toContainText('评分 门将');
      await expect(page.getByTestId('profile-hidden-rating-note')).toHaveCount(0);
      await expect(page.getByTestId('profile-missing-fields')).toContainText('缺失字段（1）');
      await expect(page.getByTestId('profile-missing-fields')).toContainText('合同到期');
      await expect(page.getByTestId('profile-quality-missing')).toHaveText('1');
    } finally {
      await close();
    }
  });
});
