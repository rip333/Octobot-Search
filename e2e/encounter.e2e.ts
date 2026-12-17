import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './support/test';

const RECOMMENDED = 'A Very Long Collection Name Number 6';

test('an encounter is picked, copied, reopened, and played', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('link', { name: 'Encounter builder' }).click();
  const summary = page.getByRole('region', { name: 'Your encounter' });
  const villain = page.getByRole('button', { name: 'Set 2', exact: true });
  await expect(summary.getByRole('button', { name: 'Copy link' })).toBeDisabled();

  // Several villains at a time, and each can be taken out again.
  const other = page.getByRole('button', { name: 'Set 5', exact: true });
  await other.click();
  await villain.click();
  await expect(summary.getByRole('heading', { name: 'Set 5 + Set 2' })).toBeVisible();
  await expect(other).toHaveAttribute('aria-pressed', 'true');
  await summary.getByRole('button', { name: 'Remove Set 5' }).click();
  await expect(villain).toHaveAttribute('aria-pressed', 'true');
  await expect(other).toHaveAttribute('aria-pressed', 'false');

  // Its required set comes along and cannot be turned off.
  const required = page.getByRole('button', { name: 'Set 3 Required' });
  await required.click({ force: true });
  await expect(required).toHaveAttribute('aria-pressed', 'true');

  await expect(summary.getByText('0 of 1 modular set')).toBeVisible();
  await summary.getByRole('button', { name: 'Use recommended' }).click();
  await expect(summary.getByText('1 of 1 modular set')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id)).toEqual([]);

  await summary.getByRole('button', { name: 'Copy link' }).click();
  await expect(summary.getByText(/^Copied/)).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  await page.goto(link);
  await expect(villain).toHaveAttribute('aria-pressed', 'true');
  await expect(summary.getByRole('button', { name: `Remove ${RECOMMENDED}` })).toBeVisible();

  await summary.getByRole('button', { name: 'Play this encounter' }).click();
  await expect(page.getByText('Added 5 cards.')).toBeVisible();
  const stacks = page.locator('[data-stack]');
  await expect(stacks.and(page.getByLabel('Test Villain'))).toHaveCount(1);
  await expect(stacks.and(page.getByLabel(/^Encounter deck 2 cards/))).toHaveCount(1);
  await expect(stacks).toHaveCount(3);

  // The copied link does the same when pasted.
  await page.getByRole('button', { name: 'Clear table' }).click();
  await page.locator('#add-cards').fill(link);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Added 5 cards.')).toBeVisible();
  await expect(stacks).toHaveCount(3);
});

test('typing narrows the sets without changing what is picked', async ({ page }) => {
  await page.goto('/encounter?sets=00000000-0000-4000-8000-000000000002');
  await page.getByRole('searchbox', { name: 'Find a set' }).fill('number 6');
  await expect(page.getByText('1 match')).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${RECOMMENDED}`) }).click();
  await expect(page).toHaveURL(/sets=[^&]*000002,[^&]*000006&aside=/);
});
