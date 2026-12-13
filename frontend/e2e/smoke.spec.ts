import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Set SCREENSHOT_DIR to also save pictures of each step. */
async function snapshot(page: Page, name: string, { fullPage = true } = {}) {
  const directory = process.env.SCREENSHOT_DIR;
  if (directory) {
    await page.screenshot({ path: `${directory}/${name}.png`, fullPage });
  }
}

const fitsTheScreen = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('a new visitor registers, filters the events and books two tickets', async ({ page }) => {
  // The app is behind login.
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await snapshot(page, '1-login');

  // Register. Every run makes its own account.
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Name').fill('Smoke Tester');
  await page.getByLabel('Email').fill(`smoke-${randomUUID()}@example.com`);
  await page.getByLabel('Password').fill(randomUUID());
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
  await expect(page.getByRole('article').first()).toBeVisible();
  await snapshot(page, '2-dashboard');

  // Filter: by category, then by the name of the first concert with seats.
  await page.getByLabel('Category').selectOption('CONCERT');
  await expect(page).toHaveURL(/category=CONCERT/);
  // The previous cards stay on screen until the results arrive, so wait for them.
  await expect(page.getByRole('article').filter({ hasNotText: 'Concert' })).toHaveCount(0);
  const bookable = page
    .getByRole('article')
    .filter({ has: page.getByRole('button', { name: /^Book/, disabled: false }) })
    .first();
  const name = await bookable.getByRole('heading').innerText();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await expect(page).toHaveURL(/name=/);
  await expect(page.getByRole('article')).toHaveCount(1);
  await snapshot(page, '3-filtered');

  // Book two tickets.
  const card = page.getByRole('article', { name });
  const seats = card.getByText(/\d+ seats? left/);
  const before = Number.parseInt(await seats.innerText(), 10);
  const opener = card.getByRole('button', { name: `Book ${name}` });

  // Escape closes the dialog and gives focus back to the button.
  await opener.click();
  await expect(page.getByLabel('Tickets')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(opener).toBeFocused();

  await opener.click();
  await page.getByRole('button', { name: 'Add a ticket' }).click();
  await snapshot(page, '4-booking-dialog', { fullPage: false });
  await page.getByRole('button', { name: 'Confirm booking' }).click();

  await expect(page.getByText(`Booked 2 tickets for ${name}`)).toBeVisible();
  await expect(seats).toHaveText(`${before - 2} seats left`);
  await snapshot(page, '5-booked');

  // The smallest screen we support.
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('article').nth(1)).toBeVisible();
  expect(await fitsTheScreen(page)).toBe(true);
  await snapshot(page, '6-mobile-dashboard');
  await page.getByRole('article').getByRole('button', { disabled: false }).first().click();
  expect(await fitsTheScreen(page)).toBe(true);
  await snapshot(page, '7-mobile-dialog', { fullPage: false });
  // "trial" checks that nothing covers the button, such as the toast, without booking.
  await page.getByRole('button', { name: 'Confirm booking' }).click({ trial: true, timeout: 2000 });
});
