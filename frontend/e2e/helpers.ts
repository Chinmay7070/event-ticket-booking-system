import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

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
