import { expect, test, type Page } from '@playwright/test';
import { launchApp } from './helpers';

const EXPERIMENTAL = 'demo-experimental-import';

/** Open My Club on the 60-player demo import (Northbridge United has 8 players). */
async function openExperimentalMyClub(page: Page): Promise<void> {
  await page.getByTestId('nav-club').click();
  await expect(page.getByTestId('my-club-page')).toBeVisible();
  await page.getByTestId('active-import-select').selectOption(EXPERIMENTAL);
  await expect(page.getByTestId('club-search-input')).toBeVisible();
  await expect(page.getByTestId('club-suggestion-9001')).toContainText('8');
}

async function currentFilled(page: Page): Promise<string> {
  const value = await page.getByTestId('lineup-summary').getAttribute('data-filled');
  expect(value).not.toBeNull();
  return value!;
}

test.describe('[mock] My Club tactics board', () => {
  test('search, roles, swaps, formation library, reference and persistence', async () => {
    const { page, close } = await launchApp();
    try {
      await openExperimentalMyClub(page);

      // Landing hero exposes catalogue totals and suggestion chips.
      const hero = page.getByTestId('club-hero');
      await expect(hero).toContainText('30');
      await expect(hero).toContainText('79');
      await expect(hero).toContainText('15');

      // Unknown club shows a no-result explanation.
      await page.getByTestId('club-search-input').fill('Nowhere Rovers');
      await page.getByTestId('club-search-submit').click();
      await expect(page.getByTestId('club-no-results')).toContainText('Nowhere Rovers');

      // A single match opens straight into the workspace with an auto-picked XI.
      await page.getByTestId('club-search-input').fill('Northbridge');
      await page.getByTestId('club-search-input').press('Enter');
      await expect(page.getByTestId('club-name')).toHaveText('Northbridge United');
      await expect(page.getByTestId('club-header')).toContainText('8');
      await expect(page.getByTestId('tactics-pitch')).toHaveAttribute(
        'data-formation',
        'fm26_4_2_3_1_dm_wide',
      );
      await expect(page.locator('[data-testid^="pitch-slot-"]')).toHaveCount(11);
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '8');
      await expect(page.getByTestId('pitch-slot-GK')).toHaveAttribute('data-empty', 'false');
      await expect(page.getByTestId('slot-inspector-title')).toHaveText('门将');

      // In-possession and out-of-possession roles are both editable for the GK slot.
      const ipSelect = page.getByTestId('role-select-ip');
      const ipValues = await ipSelect
        .locator('option')
        .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
      expect(ipValues.length).toBeGreaterThan(1);
      const ipInfoBefore = await page.getByTestId('role-info-ip').innerText();
      await ipSelect.selectOption(ipValues[1]!);
      await expect(ipSelect).toHaveValue(ipValues[1]!);
      await expect
        .poll(async () => page.getByTestId('role-info-ip').innerText())
        .not.toBe(ipInfoBefore);

      await page.getByTestId('phase-oop').click();
      const oopSelect = page.getByTestId('role-select-oop');
      const oopValues = await oopSelect
        .locator('option')
        .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
      expect(oopValues.length).toBeGreaterThan(1);
      const oopInfoBefore = await page.getByTestId('role-info-oop').innerText();
      await oopSelect.selectOption(oopValues[1]!);
      await expect(oopSelect).toHaveValue(oopValues[1]!);
      await expect
        .poll(async () => page.getByTestId('role-info-oop').innerText())
        .not.toBe(oopInfoBefore);
      await page.getByTestId('phase-ip').click();

      // Assigning a player who is already on the pitch swaps the two slots.
      const gkBefore = await page.getByTestId('pitch-slot-GK').getAttribute('data-player-uid');
      expect(gkBefore).toBeTruthy();
      const filledSlotIds = await page
        .locator('[data-testid^="pitch-slot-"][data-empty="false"]')
        .evaluateAll((elements) => elements.map((element) => (element as HTMLElement).dataset.slotId));
      const otherSlotId = filledSlotIds.find((slotId) => slotId && slotId !== 'GK');
      expect(otherSlotId).toBeTruthy();
      const otherUid = await page
        .getByTestId(`pitch-slot-${otherSlotId}`)
        .getAttribute('data-player-uid');
      expect(otherUid).toBeTruthy();
      await page.getByTestId(`candidate-${otherUid}`).click();
      await expect(page.getByTestId('pitch-slot-GK')).toHaveAttribute('data-player-uid', otherUid!);
      await expect(page.getByTestId(`pitch-slot-${otherSlotId}`)).toHaveAttribute(
        'data-player-uid',
        gkBefore!,
      );
      await expect(page.getByText(/交换位置/)).toBeVisible();
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '8');

      // Removing frees the slot; the bench filter can put the player back.
      await page.getByTestId('inspector-remove-player').click();
      await expect(page.getByTestId('pitch-slot-GK')).toHaveAttribute('data-empty', 'true');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '7');
      await page.getByTestId('squad-filter-bench').click();
      await expect(page.locator('[data-testid^="squad-row-"]')).toHaveCount(1);
      await page.getByTestId(`squad-assign-${otherUid}`).click();
      await expect(page.getByTestId('pitch-slot-GK')).toHaveAttribute('data-player-uid', otherUid!);
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '8');
      await page.getByTestId('squad-filter-all').click();

      // Clear and auto-pick round-trip.
      await page.getByTestId('lineup-clear-button').click();
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '0');
      await expect(
        page.locator('[data-testid^="pitch-slot-"][data-empty="true"]'),
      ).toHaveCount(11);
      await page.getByTestId('lineup-auto-button').click();
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '8');

      // Formation library: 12 FM26 presets + 18 classic = 30 formations.
      await page.getByTestId('formation-library-button').click();
      await expect(page.getByTestId('formation-library')).toBeVisible();
      await expect(page.getByTestId('formation-library')).toContainText('FM26/27 预设阵型');
      await expect(page.getByTestId('formation-library')).toContainText('经典与扩展阵型');
      await expect(page.locator('[data-testid^="formation-option-"]')).toHaveCount(30);
      await page.getByTestId('formation-option-classic_4_3_3').click();
      await expect(page.getByTestId('formation-library')).toHaveCount(0);
      await expect(page.getByTestId('tactics-pitch')).toHaveAttribute(
        'data-formation',
        'classic_4_3_3',
      );
      await expect(page.getByTestId('formation-select')).toHaveValue('classic_4_3_3');
      await expect(page.locator('[data-testid^="pitch-slot-"]')).toHaveCount(11);
      const carried = await currentFilled(page);
      expect(Number(carried)).toBeGreaterThan(0);
      expect(Number(carried)).toBeLessThanOrEqual(8);

      // Escape closes the library without changing formation.
      await page.getByTestId('formation-library-button').click();
      await expect(page.getByTestId('formation-library')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('formation-library')).toHaveCount(0);
      await expect(page.getByTestId('formation-select')).toHaveValue('classic_4_3_3');

      // Reference handbook lists every position and both phase role sets.
      await page.getByTestId('role-reference').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-testid^="position-card-"]')).toHaveCount(15);
      await expect(page.getByTestId('position-card-SW')).toContainText('旧版位置');
      await expect(page.getByTestId('role-count')).toHaveAttribute('data-count', '40');
      await expect(page.getByTestId('role-card-ip-goalkeeper')).toBeVisible();
      await page.getByTestId('role-phase-oop').click();
      await expect(page.getByTestId('role-count')).toHaveAttribute('data-count', '39');
      await expect(page.getByTestId('role-card-oop-goalkeeper')).toBeVisible();
      await page.getByTestId('role-phase-ip').click();
      await expect(page.getByTestId('role-count')).toHaveAttribute('data-count', '40');

      // Sidebar round-trip restores club, formation and lineup.
      await page.getByTestId('nav-database').click();
      await expect(page.getByTestId('nav-club')).toBeVisible();
      await page.getByTestId('nav-club').click();
      await expect(page.getByTestId('club-name')).toHaveText('Northbridge United');
      await expect(page.getByTestId('formation-select')).toHaveValue('classic_4_3_3');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', carried);

      // Renderer reload restores from localStorage as well.
      await page.reload();
      await expect(page.getByTestId('app-shell')).toBeVisible();
      await page.getByTestId('nav-club').click();
      await expect(page.getByTestId('my-club-page')).toBeVisible();
      await page.getByTestId('active-import-select').selectOption(EXPERIMENTAL);
      await expect(page.getByTestId('club-name')).toHaveText('Northbridge United');
      await expect(page.getByTestId('formation-select')).toHaveValue('classic_4_3_3');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', carried);
    } finally {
      await close();
    }
  });

  test('multiple tactic slots keep independent formation, lineup, roles and phase', async () => {
    const { page, close } = await launchApp();
    try {
      await openExperimentalMyClub(page);
      await page.getByTestId('club-search-input').fill('Northbridge');
      await page.getByTestId('club-search-input').press('Enter');
      await expect(page.getByTestId('club-name')).toHaveText('Northbridge United');

      // A fresh club starts with one slot; the last slot cannot be deleted.
      const slotCards = page.locator('[data-testid^="tactic-slot-tactic-"]');
      const nameInput = page.getByTestId('tactic-slot-name-input');
      await expect(page.getByTestId('tactic-slot-count')).toHaveText('1 / 5');
      await expect(slotCards).toHaveCount(1);
      await expect(page.getByTestId('tactic-slot-tactic-1')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('tactic-slot-delete')).toBeDisabled();
      await expect(nameInput).toHaveValue('阵型 1');

      // Slot 1: rename, switch to 4-3-3, change the GK in-possession role, show OOP.
      await nameInput.fill('控球 4-3-3');
      await nameInput.press('Enter');
      await expect(nameInput).toHaveValue('控球 4-3-3');
      await page.getByTestId('formation-select').selectOption('classic_4_3_3');
      await expect(page.getByTestId('tactic-slot-tactic-1')).toHaveAttribute(
        'data-formation',
        'classic_4_3_3',
      );
      await expect(page.getByTestId('tactic-slot-tactic-1')).toContainText('控球 4-3-3');
      await page.getByTestId('pitch-slot-GK').click();
      const ipSelect = page.getByTestId('role-select-ip');
      const ipValues = await ipSelect
        .locator('option')
        .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
      expect(ipValues.length).toBeGreaterThan(1);
      await ipSelect.selectOption(ipValues[1]!);
      const slot1Filled = await currentFilled(page);

      // Slot 2 starts fresh on the default formation with an auto-picked XI.
      await page.getByTestId('tactic-slot-add').click();
      await expect(page.getByTestId('tactic-slot-count')).toHaveText('2 / 5');
      await expect(slotCards).toHaveCount(2);
      await expect(page.getByTestId('tactic-slot-tactic-2')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('tactic-slot-tactic-2')).toContainText('阵型 2');
      await expect(page.getByTestId('tactic-slot-tactic-1')).toHaveAttribute('data-active', 'false');
      await expect(page.getByTestId('tactic-slot-tactic-1')).toHaveAttribute(
        'data-formation',
        'classic_4_3_3',
      );
      await expect(page.getByTestId('tactic-slot-tactic-2')).toHaveAttribute(
        'data-formation',
        'fm26_4_2_3_1_dm_wide',
      );
      await expect(page.getByTestId('formation-select')).toHaveValue('fm26_4_2_3_1_dm_wide');
      await expect(page.getByTestId('phase-ip')).toHaveAttribute('data-active', 'true');
      await expect(nameInput).toHaveValue('阵型 2');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '8');

      // Slot 2: switch to 3-5-2, show OOP and bench the goalkeeper.
      await page.getByTestId('formation-select').selectOption('classic_3_5_2');
      const slot2Carried = Number(await currentFilled(page));
      expect(slot2Carried).toBeGreaterThan(1);
      await page.getByTestId('phase-oop').click();
      await page.getByTestId('pitch-slot-GK').click();
      await page.getByTestId('inspector-remove-player').click();
      const slot2Filled = String(slot2Carried - 1);
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', slot2Filled);

      // Returning to slot 1 restores its own formation, phase, lineup and role.
      await page.getByTestId('tactic-slot-tactic-1').click();
      await expect(page.getByTestId('tactic-slot-tactic-1')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('formation-select')).toHaveValue('classic_4_3_3');
      await expect(page.getByTestId('phase-ip')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', slot1Filled);
      await expect(nameInput).toHaveValue('控球 4-3-3');
      await page.getByTestId('pitch-slot-GK').click();
      await expect(page.getByTestId('role-select-ip')).toHaveValue(ipValues[1]!);

      // Switching back to slot 2 restores its separate state.
      await page.getByTestId('tactic-slot-tactic-2').click();
      await expect(page.getByTestId('formation-select')).toHaveValue('classic_3_5_2');
      await expect(page.getByTestId('phase-oop')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', slot2Filled);

      // Duplicating copies the active slot but edits stay independent.
      await page.getByTestId('tactic-slot-duplicate').click();
      await expect(page.getByTestId('tactic-slot-count')).toHaveText('3 / 5');
      await expect(page.getByTestId('tactic-slot-tactic-3')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('tactic-slot-tactic-3')).toContainText('阵型 2 副本');
      await expect(nameInput).toHaveValue('阵型 2 副本');
      await expect(page.getByTestId('formation-select')).toHaveValue('classic_3_5_2');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', slot2Filled);
      await page.getByTestId('formation-select').selectOption('classic_4_3_3');
      await page.getByTestId('lineup-auto-button').click();
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '8');
      await expect(page.getByTestId('tactic-slot-tactic-2')).toHaveAttribute(
        'data-formation',
        'classic_3_5_2',
      );
      await expect(page.getByTestId('tactic-slot-tactic-2')).toHaveAttribute(
        'data-filled',
        slot2Filled,
      );
      await page.getByTestId('tactic-slot-tactic-2').click();
      await expect(page.getByTestId('formation-select')).toHaveValue('classic_3_5_2');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', slot2Filled);

      // The fifth slot is the cap; add and duplicate lock once full.
      await page.getByTestId('tactic-slot-add').click();
      await page.getByTestId('tactic-slot-add').click();
      await expect(page.getByTestId('tactic-slot-count')).toHaveText('5 / 5');
      await expect(slotCards).toHaveCount(5);
      await expect(page.getByTestId('tactic-slot-add')).toBeDisabled();
      await expect(page.getByTestId('tactic-slot-duplicate')).toBeDisabled();

      // Deleting the active slot falls back to its neighbour and frees the cap.
      await expect(page.getByTestId('tactic-slot-tactic-5')).toHaveAttribute('data-active', 'true');
      await page.getByTestId('tactic-slot-delete').click();
      await expect(page.getByTestId('tactic-slot-count')).toHaveText('4 / 5');
      await expect(slotCards).toHaveCount(4);
      await expect(page.getByTestId('tactic-slot-tactic-4')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('tactic-slot-add')).toBeEnabled();
      await expect(page.getByTestId('tactic-slot-duplicate')).toBeEnabled();

      // Clearing the name restores a usable default on blur.
      await nameInput.fill('   ');
      await nameInput.blur();
      await expect(nameInput).not.toHaveValue('');

      // Renderer reload restores every slot and the active selection.
      await page.reload();
      await expect(page.getByTestId('app-shell')).toBeVisible();
      await page.getByTestId('nav-club').click();
      await expect(page.getByTestId('my-club-page')).toBeVisible();
      await page.getByTestId('active-import-select').selectOption(EXPERIMENTAL);
      await expect(page.getByTestId('club-name')).toHaveText('Northbridge United');
      await expect(page.getByTestId('tactic-slot-count')).toHaveText('4 / 5');
      await expect(slotCards).toHaveCount(4);
      await expect(page.getByTestId('tactic-slot-tactic-1')).toContainText('控球 4-3-3');
      await expect(page.getByTestId('tactic-slot-tactic-1')).toHaveAttribute(
        'data-formation',
        'classic_4_3_3',
      );
      await expect(page.getByTestId('tactic-slot-tactic-2')).toHaveAttribute(
        'data-formation',
        'classic_3_5_2',
      );
      await expect(page.getByTestId('tactic-slot-tactic-2')).toHaveAttribute('data-filled', slot2Filled);
      await expect(page.getByTestId('tactic-slot-tactic-3')).toContainText('阵型 2 副本');
      await expect(page.getByTestId('tactic-slot-tactic-4')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('formation-select')).toHaveValue('fm26_4_2_3_1_dm_wide');
    } finally {
      await close();
    }
  });

  test('legacy single-slot state restores as the first tactic slot', async () => {
    const { page, close } = await launchApp();
    try {
      await openExperimentalMyClub(page);
      await page.evaluate((key) => {
        window.localStorage.setItem(
          key,
          JSON.stringify({
            clubUid: 9001,
            clubName: 'Northbridge United',
            formationId: 'classic_4_3_3',
            lineup: {},
            phase: 'out_of_possession',
          }),
        );
      }, `pitchlens.myclub.v1:${EXPERIMENTAL}`);

      await page.reload();
      await expect(page.getByTestId('app-shell')).toBeVisible();
      await page.getByTestId('nav-club').click();
      await expect(page.getByTestId('my-club-page')).toBeVisible();
      await page.getByTestId('active-import-select').selectOption(EXPERIMENTAL);
      await expect(page.getByTestId('club-name')).toHaveText('Northbridge United');
      await expect(page.getByTestId('tactic-slot-count')).toHaveText('1 / 5');
      await expect(page.getByTestId('tactic-slot-tactic-1')).toContainText('阵型 1');
      await expect(page.getByTestId('formation-select')).toHaveValue('classic_4_3_3');
      await expect(page.getByTestId('phase-oop')).toHaveAttribute('data-active', 'true');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '0');
    } finally {
      await close();
    }
  });

  test('ambiguous search lists matches and the header can switch clubs', async () => {
    const { page, close } = await launchApp();
    try {
      await openExperimentalMyClub(page);

      // "ers" matches Vale Rangers and Westgate Rovers.
      await page.getByTestId('club-search-input').fill('ers');
      await page.getByTestId('club-search-input').press('Enter');
      await expect(page.getByTestId('club-matches')).toBeVisible();
      await expect(page.getByTestId('club-match-9004')).toContainText('Vale Rangers');
      await expect(page.getByTestId('club-match-9007')).toContainText('Westgate Rovers');

      await page.getByTestId('club-match-9007').click();
      await expect(page.getByTestId('club-name')).toHaveText('Westgate Rovers');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '7');

      // Changing club returns to a cleared search box and suggestions.
      await page.getByTestId('club-change-button').click();
      await expect(page.getByTestId('club-search-input')).toBeVisible();
      await expect(page.getByTestId('club-search-input')).toHaveValue('');
      await expect(page.getByTestId('club-hero')).toBeVisible();

      await page.getByTestId('club-suggestion-9002').click();
      await expect(page.getByTestId('club-name')).toHaveText('Riverside Athletic');
      await expect(page.getByTestId('lineup-summary')).toHaveAttribute('data-filled', '8');
    } finally {
      await close();
    }
  });
});
