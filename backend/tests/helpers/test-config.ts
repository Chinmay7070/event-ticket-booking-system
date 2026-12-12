import type { AppConfig } from '../../src/config/env.js';

/** A complete, valid config for tests. Pass overrides for the field under test. */
export function buildTestConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: 'test',
    port: 4001,
    logLevel: 'silent',
    databaseUrl: 'postgresql://user:pass@localhost:5432/ticket_booking_test',
    testDatabaseUrl: undefined,
    jwtSecret: 'test-only-secret-not-used-anywhere-else-0123456789',
    jwtExpiresIn: '1h',
    bcryptSaltRounds: 4,
    corsOrigins: ['http://localhost:5173'],
    authRateLimitMax: 1000,
    authRateLimitWindowMs: 900_000,
    ...overrides,
  };
}
