import { test, expect } from './support/test';

test('erinnert auf dem Dashboard an Sicherung und Kettenstand und führt zu den passenden Bereichen', async ({ page }) => {
  const backup = page.locator('[data-e2e="backup-reminder"]');
  await expect(backup).toBeVisible({ timeout: 20_000 });
  await expect(backup).toContainText('Noch keine Sicherung erstellt');
  await expect(page.locator('[data-e2e="chain-anchor-reminder"]')).toContainText('Kettenstand festhalten');

  await page.locator('[data-e2e="chain-anchor-reminder"]').click();
  await expect(page.locator('[data-e2e="audit-chain-anchor"]').getByRole('button', { name: 'Kettenstand festhalten' })).toBeVisible();
});
