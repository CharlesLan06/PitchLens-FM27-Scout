import { expect, test } from '@playwright/test';
import { launchApp, screenshot } from './helpers';

/**
 * MOCK DATA: seeded demo database. The known import has verified attributes and
 * CA/PA; the experimental import has unconfirmed CA/PA. One player intentionally
 * has a missing finishing value and no contract.
 */
test.describe('[mock] Player profile badges', () => {
  test('52 attributes and CA/PA show verified for the known build', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('player-row-900001').click();

      await expect(page.getByTestId('profile-name')).toHaveText('Demo Anchor');
      const attributes = page.locator('[data-testid^="attr-row-"]');
      await expect(attributes).toHaveCount(52);

      const statuses = await attributes.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('data-status')),
      );
      expect(new Set(statuses)).toEqual(new Set(['verified']));

      await expect(page.getByTestId('ability-ca')).toHaveAttribute('data-status', 'verified');
      await expect(page.getByTestId('ability-pa')).toHaveAttribute('data-status', 'verified');
      await expect(page.getByTestId('ability-ca')).toContainText('158');
      await expect(page.getByTestId('ability-pa')).toContainText('170');

      await screenshot(page, 'player-profile-known');
    } finally {
      await close();
    }
  });

  test('attribute values use the game colour tiers', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('player-row-900001').click();

      await expect(page.getByTestId('attribute-color-legend')).toBeVisible();
      await expect(page.getByTestId('attr-value-crossing')).toHaveAttribute('data-tone', 'good');
      await expect(page.getByTestId('attr-value-crossing')).toHaveText('14');
      await expect(page.getByTestId('attr-value-dribbling')).toHaveAttribute('data-tone', 'elite');
      await expect(page.getByTestId('attr-value-dribbling')).toHaveText('15');
      await expect(page.getByTestId('attr-value-off_the_ball')).toHaveAttribute('data-tone', 'elite');

      await page.getByTestId('profile-back').click();
      await page.getByTestId('player-row-900005').click();

      await expect(page.getByTestId('attr-value-crossing')).toHaveAttribute('data-tone', 'average');
      await expect(page.getByTestId('attr-value-crossing')).toHaveText('8');
      await expect(page.getByTestId('attr-value-finishing')).not.toHaveAttribute('data-tone', /.*/);
      await expect(page.getByTestId('attr-value-finishing')).toHaveText('—');
    } finally {
      await close();
    }
  });

  test('missing values are placeholders and not_applicable renders N/A', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('player-row-900005').click();

      const finishing = page.getByTestId('attr-row-finishing');
      await expect(finishing).toHaveAttribute('data-status', 'missing');
      await expect(finishing).toContainText('—');
      await expect(finishing).not.toContainText('0');

      await expect(page.getByText('不适用').first()).toBeVisible();
      await expect(page.getByText('N/A').first()).toBeVisible();

      await screenshot(page, 'player-profile-missing');
    } finally {
      await close();
    }
  });

  test('market value displays as ****万 while other contract figures stay raw', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('player-row-900001').click();

      const valueRow = page.getByTestId('contract-row-value');
      await expect(valueRow).toContainText('****万');
      await expect(valueRow).toHaveAttribute('data-status', 'unconfirmed');
      await expect(valueRow).not.toContainText('90,250,100');
      await expect(valueRow).not.toContainText('90250100');

      const wageRow = page.getByTestId('contract-row-wage');
      await expect(wageRow).toContainText('8001');
      await expect(wageRow).not.toContainText('****万');

      await page.getByTestId('profile-back').click();
      await page.getByTestId('player-row-900005').click();
      await expect(page.getByTestId('contract-row-value')).toHaveCount(0);
      await expect(page.getByText('合同信息未发布')).toBeVisible();
    } finally {
      await close();
    }
  });

  test('experimental import exposes unconfirmed CA/PA badges', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('active-import-select').selectOption('demo-experimental-import');
      await page.getByTestId('player-search-input').fill('Aaron Anchor');
      await page.getByTestId('apply-filters').click();
      await page.getByTestId('player-row-800001').click();

      await expect(page.getByTestId('ability-ca')).toHaveAttribute('data-status', 'unconfirmed');
      await expect(page.getByTestId('ability-pa')).toHaveAttribute('data-status', 'unconfirmed');
      await expect(page.getByTestId('experimental-banner')).toBeVisible();
    } finally {
      await close();
    }
  });
});
