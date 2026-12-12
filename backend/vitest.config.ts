import { defineConfig } from 'vitest/config';
import { resolveTestDatabaseUrl } from './tests/helpers/test-database-url.js';

// Dummy, local-only values so tests never depend on a developer's .env file.
// The integration tests talk to the separate Postgres test database
// (see docker-compose.yml). No in-memory database is used anywhere.
const testDatabaseUrl = resolveTestDatabaseUrl();

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Applies pending migrations to the test database once before the suite.
    globalSetup: ['./tests/helpers/global-setup.ts'],
    // Every integration test file shares one database, so files run one by one.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      PORT: '4001',
      LOG_LEVEL: 'silent',
      DATABASE_URL: testDatabaseUrl,
      TEST_DATABASE_URL: testDatabaseUrl,
      JWT_SECRET: 'test-only-secret-not-used-anywhere-else-0123456789',
      JWT_EXPIRES_IN: '1h',
      // Low cost keeps password hashing fast; production uses 12.
      BCRYPT_SALT_ROUNDS: '4',
      CORS_ORIGINS: 'http://localhost:5173',
      AUTH_RATE_LIMIT_MAX: '1000',
      AUTH_RATE_LIMIT_WINDOW_MS: '900000',
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // server.ts only starts the listener; it holds no logic worth testing.
      exclude: ['src/server.ts', 'src/generated/**'],
      reporter: ['text', 'html', 'lcov'],
    },
  },
});
