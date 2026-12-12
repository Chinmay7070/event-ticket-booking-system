import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { assertTestDatabaseUrl } from './database.js';
import { resolveTestDatabaseUrl } from './test-database-url.js';

const require = createRequire(import.meta.url);

/**
 * Vitest globalSetup: runs once before the whole suite.
 * It applies every pending migration to the test database, so tests always see
 * the current schema. The guard stops it from ever migrating a dev database.
 */
export default function setup(): void {
  const databaseUrl = resolveTestDatabaseUrl();
  assertTestDatabaseUrl(databaseUrl);

  const prismaCli = require.resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: new URL('../..', import.meta.url),
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'pipe',
  });
}
