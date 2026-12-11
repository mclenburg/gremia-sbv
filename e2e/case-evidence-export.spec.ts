import { test, expect } from './support/test';

function navigation(page: import('@playwright/test').Page) {
  return page.getByRole('navigation', { name: 'Hauptnavigation' });
}

test('exportiert den Nachweis zur Fallakte aus der Fallübersicht', async ({ page }) => {
  await navigation(page).getByRole('button', { name: 'Fallakte', exact: true }).click();
  const caseRow = page.locator('[data-e2e="case-row-TEST-0002"]');
  await expect(caseRow).toBeVisible({ timeout: 20_000 });
  await caseRow.press('Enter');

  const evidence = page.locator('[data-e2e="case-evidence-export"]');
  await evidence.getByRole('button', { name: 'Nachweis exportieren' }).click();
  await expect(evidence.getByRole('status')).toHaveText('Nachweis zur Fallakte wurde gespeichert.');
});

test('hält den Kettenstand des Protokolls im Compliance-Center fest', async ({ page }) => {
  await navigation(page).getByRole('button', { name: 'Compliance', exact: true }).click();

  const anchor = page.locator('[data-e2e="audit-chain-anchor"]');
  await anchor.getByRole('button', { name: 'Kettenstand festhalten' }).click();
  await expect(anchor.getByRole('status')).toContainText('Kettenstand bei Eintrag 3 festgehalten.');
});
