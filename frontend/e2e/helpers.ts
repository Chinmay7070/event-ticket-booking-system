import { existsSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

export const DESKTOP = { width: 1280, height: 720 };
/** The smallest screen we support. */
export const PHONE = { width: 360, height: 740 };

/** Set SCREENSHOT_DIR to also save pictures of each step. */
export async function snapshot(page: Page, name: string, { fullPage = true } = {}) {
  const directory = process.env.SCREENSHOT_DIR;
  if (directory) {
    await page.screenshot({ path: `${directory}/${name}.png`, fullPage });
  }
}

/** Fails when the page scrolls sideways. */
export async function expectNoSidewaysScroll(page: Page) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(fits).toBe(true);
}

/** The seeded admin's sign-in details, from the environment or backend/.env. */
export function adminCredentials() {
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
export async function fillSecret(field: Locator, secret: string) {
  await field.fill(secret).catch(() => {
    throw new Error('Could not fill the password field');
  });
}
