import { expect, test } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import { DEMO_DB, freshDbPath, launchApp } from './helpers';

/**
 * MOCK DATA: this spec never touches the shared demo database.  It copies the
 * seeded demo DB and injects a synthetic verification ledger so the renderer
 * can be exercised for provenance labels, tooltips and the quality overview.
 * The real 27.2.0 results are asserted by the backend suite; these ledger rows
 * are UI fixtures only and are NOT evidence for any build.
 *
 * The demo-known import stays at build 27.1.1+2511875 (quality fixture): its
 * CA/PA are labelled as manual spot-check, finishing as inherited from an
 * older verified build, and age as a user_override — mirroring the UI states
 * that a real 27.2.0 import would display.
 */
const KNOWN_IMPORT = 'demo-known-import';

function prepareProvenanceDb(): string {
  const target = freshDbPath('verification-provenance');
  const source = new DatabaseSync(DEMO_DB, { readOnly: true });
  try {
    source.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
  } finally {
    source.close();
  }
  const db = new DatabaseSync(target);
  try {
    const now = '2026-12-17T12:00:00+00:00';
    const insert = db.prepare(
      `INSERT INTO field_verifications
        (save_import_id, game, build, build_number, field_key, verification_state,
         verification_source, evidence_ref, inherited_from_build, field_signature, note, updated_at)
       VALUES (?, 'FM27', '27.1.1+2511875', 2511875, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const manualEvidence = 'docs/ca_pa_validation.md';
    insert.run(
      KNOWN_IMPORT,
      'player.ability.current',
      'verified',
      'manual_spotcheck',
      manualEvidence,
      null,
      '1'.repeat(64),
      'e2e provenance fixture: existing manual spot-check record',
      now,
    );
    insert.run(
      KNOWN_IMPORT,
      'player.ability.potential',
      'verified',
      'manual_spotcheck',
      manualEvidence,
      null,
      '1'.repeat(64),
      'e2e provenance fixture: existing manual spot-check record',
      now,
    );
    insert.run(
      KNOWN_IMPORT,
      'player.attributes.finishing',
      'verified',
      'inherited_build',
      'docs/v1.2.0_manual_validation.md',
      '27.1.0+2500000',
      '2'.repeat(64),
      '继承自已验证 build 27.1.0+2500000（manual_spotcheck，字段签名一致）',
      now,
    );
    insert.run(
      KNOWN_IMPORT,
      'player.age',
      'verified',
      'user_override',
      'docs/v1.2.0_build_verification.md#user-override-27.2.0',
      null,
      '3'.repeat(64),
      '用户指定验证，未人工对拍：用户明确要求，无需人工对拍。',
      now,
    );
    insert.run(
      KNOWN_IMPORT,
      'player.contract.wage',
      'unconfirmed',
      null,
      'docs/v1.2.0_build_verification.md',
      null,
      '4'.repeat(64),
      '字段签名变化，需重新对拍（build 27.1.0+2500000 的签名与当前不一致）',
      now,
    );

    // Promote the registry row for age to verified (with the override) so the
    // overview shows the same user_override label as the player profile.
    db.prepare(
      `UPDATE field_quality SET status = 'verified',
         note = COALESCE(note, '') || '；e2e provenance fixture: user_override (not a manual spot-check)'
       WHERE save_import_id = ? AND entity_type = 'player' AND entity_uid = '*' AND field_name = 'age'`,
    ).run(KNOWN_IMPORT);
    const row = db
      .prepare('SELECT quality_json FROM save_imports WHERE id = ?')
      .get(KNOWN_IMPORT) as { quality_json: string } | undefined;
    if (!row) throw new Error('demo-known-import is missing from the seeded demo DB');
    const quality = JSON.parse(row.quality_json) as Record<string, number>;
    quality.verified = (quality.verified ?? 0) + 1;
    quality.unconfirmed = Math.max(0, (quality.unconfirmed ?? 0) - 1);
    db.prepare('UPDATE save_imports SET quality_json = ? WHERE id = ?').run(
      JSON.stringify(quality),
      KNOWN_IMPORT,
    );
  } finally {
    db.close();
  }
  return target;
}

test.describe('[mock] verification provenance labels and quality overview', () => {
  test('verified fields expose traceable source text and tooltips for every source', async () => {
    test.setTimeout(180_000);
    const dbPath = prepareProvenanceDb();
    const { page, close } = await launchApp({ dbPath });
    try {
      await page.getByTestId('nav-database').click();
      await page.getByTestId('active-import-select').selectOption(KNOWN_IMPORT);
      await expect(page.getByTestId('player-row-900001')).toBeVisible();
      await page.getByTestId('player-row-900001').click();
      await expect(page.getByTestId('profile-name')).toHaveText('Demo Anchor');

      // Four-state status is unchanged: all three are still plain verified.
      const ca = page.getByTestId('ability-ca');
      await expect(ca).toHaveAttribute('data-status', 'verified');
      const manualTag = ca.locator('[data-testid="verification-source"]');
      await expect(manualTag).toHaveAttribute('data-source', 'manual_spotcheck');
      await expect(manualTag).toContainText('人工对拍');
      await expect(manualTag).toHaveAttribute('title', /人工对拍已验证/);
      await expect(manualTag).toHaveAttribute('title', /证据：docs\/ca_pa_validation\.md/);
      await expect(page.getByTestId('ca-pa-source')).toContainText('CA/PA 来源：人工对拍');

      // inherited_build shows the build it came from, in text not colour.
      const finishing = page.getByTestId('attr-row-finishing');
      await expect(finishing).toHaveAttribute('data-status', 'verified');
      const inheritedTag = finishing.locator('[data-testid="verification-source"]');
      await expect(inheritedTag).toHaveAttribute('data-source', 'inherited_build');
      await expect(inheritedTag).toContainText('继承自已验证 build');
      await expect(inheritedTag).toContainText('27.1.0+2500000');
      await expect(inheritedTag).toHaveAttribute('data-inherited-from', '27.1.0+2500000');
      await expect(inheritedTag).toHaveAttribute('title', /继承自已验证 build/);
      await expect(inheritedTag).toHaveAttribute('title', /继承自 build 27\.1\.0\+2500000/);
      await expect(inheritedTag).toHaveAttribute(
        'title',
        /证据：docs\/v1\.2\.0_manual_validation\.md/,
      );

      // user_override displays as verified, but never as a manual spot-check.
      const age = page.getByTestId('identity-age');
      await expect(age).toHaveAttribute('data-status', 'verified');
      const overrideTag = age.locator('[data-testid="verification-source"]');
      await expect(overrideTag).toHaveAttribute('data-source', 'user_override');
      await expect(overrideTag).toContainText('用户指定，未对拍');
      await expect(overrideTag).toHaveAttribute('title', /用户指定验证，未人工对拍/);
      await expect(overrideTag).toHaveAttribute('title', /用户明确指定，无需人工对拍/);
      await expect(overrideTag).not.toHaveAttribute(
        'title',
        /manual_spotcheck|人工对拍已验证|人工对拍记录/,
      );
      await expect(overrideTag).not.toContainText('人工对拍');

      // A field carrying only the inherited tag keeps the un-tagged rows clean:
      // passing has no ledger entry in this fixture.
      await expect(
        page.getByTestId('attr-row-passing').locator('[data-testid="verification-source"]'),
      ).toHaveCount(0);

      // Light and dark both keep the text label (not colour-only).
      await page.getByTestId('nav-settings').click();
      await page.getByTestId('settings-theme-dark').click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('player-row-900001')).toBeVisible();
      await page.getByTestId('player-row-900001').click();
      const darkOverride = page
        .getByTestId('identity-age')
        .locator('[data-testid="verification-source"]');
      await expect(darkOverride).toBeVisible();
      await expect(darkOverride).toContainText('用户指定，未对拍');
      await page.getByTestId('nav-settings').click();
      await page.getByTestId('settings-theme-light').click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    } finally {
      await close();
    }
  });

  test('quality overview keeps four states and adds source distribution and signature hint', async () => {
    test.setTimeout(180_000);
    const dbPath = prepareProvenanceDb();
    const { page, close } = await launchApp({ dbPath });
    try {
      await page.getByTestId('nav-import').click();
      await page.getByTestId('active-import-select').selectOption(KNOWN_IMPORT);
      await expect(page.getByTestId('quality-panel')).toBeVisible();

      // Four-state cards still exist exactly once each; source info is additive.
      for (const status of ['verified', 'unconfirmed', 'missing', 'not_applicable']) {
        await expect(page.getByTestId(`quality-${status}`)).toBeVisible();
      }
      const distribution = page.getByTestId('quality-source-distribution');
      await expect(distribution).toBeVisible();
      await expect(distribution).toContainText('不改变上方四态计数');
      await expect(distribution).toContainText('user_override 表示用户明确指定验证、未人工对拍');
      await expect(page.getByTestId('quality-source-manual_spotcheck')).toContainText('2');
      await expect(page.getByTestId('quality-source-inherited_build')).toContainText('1');
      await expect(page.getByTestId('quality-source-user_override')).toContainText('1');
      await expect(page.getByTestId('quality-source-fmsave_verified')).toContainText('0');

      // Signature mismatch is surfaced in text, and the field stays unconfirmed.
      const changed = page.getByTestId('quality-signature-changed');
      await expect(changed).toBeVisible();
      await expect(changed).toContainText('字段签名变化，需重新对拍');
      await expect(changed).toContainText('player.contract.wage');

      // Open verified field details and page until the user_override row shows.
      await page.getByTestId('quality-verified').click();
      const details = page.getByTestId('quality-field-details');
      await expect(details).toBeVisible();
      const overrideSource = details.locator(
        '[data-testid="quality-field-source"][data-source="user_override"]',
      );
      // Wait for page 1 to finish loading before checking or advancing; the
      // pagination footer is only rendered once the page data has arrived.
      await expect(page.getByTestId('quality-details-page')).toContainText('第 1 /');
      const next = page.getByTestId('quality-details-next');
      for (let pageIndex = 0; pageIndex < 12; pageIndex += 1) {
        if ((await overrideSource.count()) > 0) break;
        if (await next.isDisabled()) break;
        await next.click();
        await expect(page.getByTestId('quality-details-page')).toContainText(
          `第 ${pageIndex + 2} /`,
        );
      }
      await expect(overrideSource.first()).toBeVisible();
      await expect(overrideSource.first()).toContainText('用户指定验证，未人工对拍');
      await expect(overrideSource.first()).toHaveAttribute(
        'title',
        /用户指定验证，未人工对拍/,
      );
      await expect(details).toContainText('证据：docs/v1.2.0_build_verification.md');

      // Unconfirmed details never gain a verified source chip.
      await page.getByTestId('quality-unconfirmed').click();
      await expect(page.getByTestId('quality-details-loading')).toHaveCount(0);
      await expect(
        page.getByTestId('quality-field-details').locator('[data-testid="quality-field-source"]'),
      ).toHaveCount(0);
    } finally {
      await close();
    }
  });

  test('about page documents the four sources, inheritance rule and the pending override policy', async () => {
    const { page, close } = await launchApp();
    try {
      await page.getByTestId('nav-settings').click();
      await page.getByTestId('settings-group-about').click();
      const sources = page.getByTestId('about-verification-sources');
      await expect(sources).toBeVisible();
      for (const text of ['fmsave_verified', 'manual_spotcheck', 'inherited_build', 'user_override']) {
        await expect(sources).toContainText(text);
      }
      await expect(sources).toContainText('用户指定验证，未人工对拍');
      const inheritance = page.getByTestId('about-verification-inheritance');
      await expect(inheritance).toContainText('字段签名变化，需重新对拍');
      await expect(inheritance).toContainText('user_override');
      await expect(inheritance).toContainText('不参与后续继承');
      const note2720 = page.getByTestId('about-verification-2720');
      await expect(note2720).toContainText('27.2.0+2531741');
      await expect(note2720).toContainText('未人工对拍');
    } finally {
      await close();
    }
  });
});
