import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { adminCredentials, fillSecret, PHONE } from '../e2e/helpers';

const FOLDER = '../docs/screenshots';
const SCREEN = { width: 1280, height: 800 };

/** Saves a picture with no leftover toast, hover state or focus ring. */
async function capture(page: Page, name: string, { fullPage = false } = {}) {
  const dismiss = page.getByRole('button', { name: 'Dismiss' });
  while ((await dismiss.count()) > 0) {
    // It may expire on its own just before the click.
    await dismiss
      .first()
      .click({ timeout: 1000 })
      .catch(() => undefined);
  }
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    (document.activeElement as HTMLElement | null)?.blur();
    await document.fonts.ready;
  });
  await page.screenshot({ path: `${FOLDER}/${name}.png`, fullPage, animations: 'disabled' });
}

async function book(page: Page, eventName: string, tickets: number) {
  await page.getByRole('button', { name: `Book ${eventName}` }).click();
  await page.getByLabel('Tickets').fill(String(tickets));
}

async function confirmBooking(page: Page) {
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

test('capture the screenshots for the README', async ({ page }) => {
  await page.setViewportSize(SCREEN);
  await page.goto('/login');
  await capture(page, '01-login');

  // A visitor with a made-up identity.
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Name').fill('Asha Rao');
  await page.getByLabel('Email').fill(`asha.${randomUUID().slice(0, 8)}@example.com`);
  await page.getByLabel('Password').fill(randomUUID());
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('article')).toHaveCount(6);
  await capture(page, '02-events-dashboard', { fullPage: true });

  await page.setViewportSize({ width: PHONE.width, height: 1400 });
  await capture(page, '08-events-mobile-360px');
  await page.setViewportSize(SCREEN);

  await page.getByLabel('Category').selectOption('SPORTS');
  await page.getByLabel('Max price (₹)').fill('1500');
  await expect(page).toHaveURL(/maxPrice=1500/);
  await expect(page.getByRole('article')).toHaveCount(2);
  await capture(page, '03-events-filtered');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('article')).toHaveCount(6);

  // Two bookings, the older of which is cancelled afterwards.
  await book(page, 'The Last Monsoon', 2);
  await confirmBooking(page);
  await book(page, 'Neon Nights Live', 3);
  await capture(page, '04-booking-dialog');
  await confirmBooking(page);

  await page.getByRole('link', { name: 'My Bookings' }).click();
  await page.getByRole('button', { name: 'Cancel booking for The Last Monsoon' }).click();
  await page.getByRole('button', { name: 'Cancel tickets' }).click();
  await expect(page.getByRole('article', { name: 'The Last Monsoon' })).toContainText('Cancelled');
  await capture(page, '05-my-bookings');
  // Give the seats back, so running this again does not wear them down.
  await page.getByRole('button', { name: 'Cancel booking for Neon Nights Live' }).click();
  await page.getByRole('button', { name: 'Cancel tickets' }).click();
  await expect(page.getByRole('button', { name: /^Cancel booking/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Log out' }).click();
  const admin = adminCredentials();
  await page.getByLabel('Email').fill(admin.email);
  await fillSecret(page.getByLabel('Password'), admin.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('link', { name: 'Admin' }).click();
  await expect(page.getByRole('row')).toHaveCount(7); // the header and six events
  await capture(page, '06-admin-events', { fullPage: true });

  // Filled in but not saved.
  const inAMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await page.getByRole('button', { name: 'New event' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Code').fill('JAZZ-2027');
  await form.getByLabel('Name').fill('Midnight Jazz Sessions');
  await form.getByLabel('Venue').fill('Blue Note Hall, Delhi');
  await form.getByLabel('Category').selectOption('CONCERT');
  await form.getByLabel('Date and time').fill(`${inAMonth}T19:30`);
  await form.getByLabel('Ticket price (₹)').fill('900');
  await form.getByLabel('Seats').fill('150');
  await capture(page, '07-admin-event-form');
});
