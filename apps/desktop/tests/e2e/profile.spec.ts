import { expect, test } from '@playwright/test';
import {
  CONTRACT_KIND_LABELS,
  SQUAD_STATUS_LABELS,
  contractValueText,
  formatCodedValue,
  formatCompactAmount,
} from '../../shared/labels';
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

  test('market value uses 万/亿 units while other contract figures stay raw', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('player-row-900001').click();

      // Demo Anchor's raw value is 90,250,100 -> 9025万.
      const valueRow = page.getByTestId('contract-row-value');
      await expect(valueRow).toContainText('9025万');
      await expect(valueRow).toHaveAttribute('data-status', 'unconfirmed');
      await expect(valueRow).not.toContainText('90,250,100');
      await expect(valueRow).not.toContainText('90250100');
      await expect(valueRow).not.toContainText('****');

      const wageRow = page.getByTestId('contract-row-wage');
      await expect(wageRow).toContainText('8001');
      await expect(wageRow).not.toContainText('万');

      await page.getByTestId('profile-back').click();
      await page.getByTestId('player-row-900005').click();
      await expect(page.getByTestId('contract-row-value')).toHaveCount(0);
      await expect(page.getByText('合同信息未发布')).toBeVisible();
    } finally {
      await close();
    }
  });

  test('compact amount formatting switches from plain to 万 and 亿', () => {
    expect(formatCompactAmount(9_659)).toBe('9659');
    expect(formatCompactAmount(10_000)).toBe('1万');
    expect(formatCompactAmount(10_000_000)).toBe('1000万');
    expect(formatCompactAmount(90_250_100)).toBe('9025万');
    expect(formatCompactAmount(100_000_000)).toBe('1亿');
    expect(formatCompactAmount(120_000_000)).toBe('1.2亿');
    expect(formatCompactAmount(292_935_844)).toBe('2.9亿');
  });

  test('coded contract values decode to readable labels', () => {
    expect(formatCodedValue({ label: 'star_player', raw: 1 }, SQUAD_STATUS_LABELS)).toBe('明星球员');
    expect(formatCodedValue({ label: 'youngster', raw: 13 }, SQUAD_STATUS_LABELS)).toBe('年轻球员');
    expect(formatCodedValue({ label: 'full_time', raw: 1 }, CONTRACT_KIND_LABELS)).toBe('全职合同');
    expect(formatCodedValue({ label: 'youth', raw: 3 }, CONTRACT_KIND_LABELS)).toBe('青年合同');
    // Unknown coded labels keep their raw code instead of rendering an object.
    expect(formatCodedValue({ label: 'unknown', raw: 2 }, CONTRACT_KIND_LABELS)).toBe('未知（代码 2）');
    expect(formatCodedValue({ label: 'unknown', raw: 0 }, SQUAD_STATUS_LABELS)).toBe('未知（代码 0）');
    // Legacy demo strings pass through and null stays a placeholder.
    expect(formatCodedValue('First Team', SQUAD_STATUS_LABELS)).toBe('First Team');
    expect(formatCodedValue(null, SQUAD_STATUS_LABELS)).toBe('—');
  });

  test('sentinel transfer-value states have explicit display text', () => {
    expect(contractValueText({ value: null, value_state: 'placeholder' })).toBe('非卖品');
    expect(contractValueText({ value: null, value_state: 'unset' })).toBe('未评估');
    expect(contractValueText({ value: null, value_state: 'zero' })).toBe('0');
    expect(contractValueText({ value: 292_935_844, value_state: 'ok' })).toBe('2.9亿');
    expect(contractValueText({ value: null, value_state: null })).toBeNull();
  });

  test('contract rows show squad status, contract type and not-for-sale value', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('player-row-900002').click();
      await expect(page.getByTestId('profile-name')).toHaveText('Demo Striker');

      const statusRow = page.getByTestId('contract-row-squad_status');
      await expect(statusRow).toContainText('明星球员');
      await expect(statusRow).not.toContainText('[object Object]');

      const kindRow = page.getByTestId('contract-row-kind');
      await expect(kindRow).toContainText('全职合同');
      await expect(kindRow).not.toContainText('[object Object]');

      const valueRow = page.getByTestId('contract-row-value');
      await expect(valueRow).toContainText('非卖品');
      await expect(valueRow).toHaveAttribute('data-status', 'unconfirmed');
      await expect(valueRow).not.toContainText('[object Object]');
      await expect(valueRow).not.toContainText('3亿');
      await expect(page.getByTestId('profile-missing-fields')).not.toContainText('身价');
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
