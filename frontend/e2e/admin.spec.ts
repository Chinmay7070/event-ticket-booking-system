import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { expectNoSidewaysScroll, PHONE, snapshot } from './helpers';

// A trace would record the admin password.
test.use({ trace: 'off' });

/** The seeded admin's sign-in details, from the environment or backend/.env. */
function adminCredentials() {
  const file = '../backend/.env';
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (!email || !password) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD, or create backend/.env');
  }
  return { email, password };
}

/** A failing fill() prints the value in the report, so secrets need their own error. */
async function fillSecret(field: Locator, secret: string) {
  await field.fill(secret).catch(() => {
    throw new Error('Could not fill the password field');
  });
}

test('the seeded admin creates, edits, fills and deletes an event', async ({ page }) => {
  const admin = adminCredentials();
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const name = `Smoke Show ${tag}`;
  const renamed = `${name} (moved)`;

  await page.goto('/login');
  await page.getByLabel('Email').fill(admin.email);
  await fillSecret(page.getByLabel('Password'), admin.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('link', { name: 'Admin' }).click();
  await expect(page.getByRole('row').nth(1)).toBeVisible();
  await snapshot(page, '11-admin');

  // Create, three days from now so it lands on the first page.
  const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await page.getByRole('button', { name: 'New event' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Code').fill(`SMK-${tag}`);
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByLabel('Venue').fill('Smoke Hall, Pune');
  await dialog.getByLabel('Category').selectOption('THEATRE');
  await dialog.getByLabel('Date and time').fill(`${soon}T19:30`);
  await dialog.getByLabel('Ticket price (₹)').fill('250');
  await dialog.getByLabel('Seats').fill('50');
  await snapshot(page, '12-new-event', { fullPage: false });
  await dialog.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByText(`Created ${name}`)).toBeVisible();

  // Edit its name.
  await page.getByRole('button', { name: `Edit ${name}` }).click();
  await dialog.getByLabel('Name').fill(renamed);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(`Saved changes to ${renamed}`)).toBeVisible();

  // Add seats.
  await page.getByRole('button', { name: `Add seats to ${renamed}` }).click();
  await dialog.getByLabel('Seats to add').fill('10');
  await dialog.getByRole('button', { name: 'Add seats' }).click();
  const row = page.getByRole('row').filter({ hasText: renamed });
  await expect(row.getByRole('cell').nth(5)).toContainText('60');

  // The narrowest width that still shows a table.
  await page.setViewportSize({ width: 1024, height: 720 });
  await expectNoSidewaysScroll(page);

  // On a phone the rows are cards, and the long form can be used to its end.
  await page.setViewportSize(PHONE);
  await expectNoSidewaysScroll(page);
  await snapshot(page, '13-mobile-admin');
  await page.getByRole('button', { name: `Edit ${renamed}` }).click();
  await expectNoSidewaysScroll(page);
  await snapshot(page, '14-mobile-edit', { fullPage: false });
  await dialog.getByRole('button', { name: 'Save changes' }).click({ trial: true });
  await page.keyboard.press('Escape');

  // Delete it, which also tidies up.
  await page.getByRole('button', { name: `Delete ${renamed}` }).click();
  await dialog.getByRole('button', { name: 'Delete event' }).click();
  await expect(page.getByText(`Deleted ${renamed}`)).toBeVisible();
  await expect(row).toHaveCount(0);
});
