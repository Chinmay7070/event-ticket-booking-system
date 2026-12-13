import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * "npm run screenshots" regenerates docs/screenshots/. Run it on a freshly
 * reset dev database (npm run db:reset in backend/), so the demo events have
 * upcoming dates and full seat counts.
 */
export default defineConfig({
  ...base,
  testDir: 'screenshots',
  // A trace would record the admin password.
  use: { ...base.use, trace: 'off' },
});
