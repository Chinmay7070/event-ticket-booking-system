import { defineConfig, devices } from '@playwright/test';

/**
 * Browser checks against the real backend and database. Before running:
 *   docker compose up -d --wait
 *   cd backend && npm run db:migrate && npm run db:seed
 * Then "npm run test:e2e" here. Servers that are already running are reused.
 */
export default defineConfig({
  testDir: 'e2e',
  // The tests share one database, so they run one at a time.
  workers: 1,
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run dev',
      cwd: '../backend',
      url: 'http://localhost:4000/api/health',
      reuseExistingServer: true,
    },
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
  ],
});
