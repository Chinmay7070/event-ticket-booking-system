import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env.js';

const validEnv = {
  NODE_ENV: 'development',
  PORT: '4000',
  LOG_LEVEL: 'info',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/dev',
  JWT_SECRET: 'a-test-secret-that-is-at-least-32-characters-long',
  JWT_EXPIRES_IN: '1h',
  BCRYPT_SALT_ROUNDS: '12',
  CORS_ORIGINS: 'http://localhost:5173, https://app.example.com',
  AUTH_RATE_LIMIT_MAX: '10',
  AUTH_RATE_LIMIT_WINDOW_MS: '900000',
};

describe('parseEnv', () => {
  it('returns a typed config from valid variables', () => {
    const config = parseEnv(validEnv);

    expect(config).toMatchObject({
      nodeEnv: 'development',
      port: 4000,
      logLevel: 'info',
      databaseUrl: validEnv.DATABASE_URL,
      jwtSecret: validEnv.JWT_SECRET,
      jwtExpiresIn: '1h',
      bcryptSaltRounds: 12,
      authRateLimitMax: 10,
      authRateLimitWindowMs: 900000,
    });
  });

  it('splits CORS_ORIGINS into a trimmed list', () => {
    const config = parseEnv(validEnv);

    expect(config.corsOrigins).toEqual(['http://localhost:5173', 'https://app.example.com']);
  });

  it('applies defaults for optional variables', () => {
    const { PORT, LOG_LEVEL, JWT_EXPIRES_IN, BCRYPT_SALT_ROUNDS, ...rest } = validEnv;
    void [PORT, LOG_LEVEL, JWT_EXPIRES_IN, BCRYPT_SALT_ROUNDS];

    const config = parseEnv(rest);

    expect(config.port).toBe(4000);
    expect(config.logLevel).toBe('info');
    expect(config.jwtExpiresIn).toBe('1h');
    expect(config.bcryptSaltRounds).toBe(12);
  });

  it('fails fast when a required variable is missing', () => {
    const { DATABASE_URL, ...rest } = validEnv;
    void DATABASE_URL;

    expect(() => parseEnv(rest)).toThrow(/DATABASE_URL/);
  });

  it('rejects a JWT secret shorter than 32 characters', () => {
    expect(() => parseEnv({ ...validEnv, JWT_SECRET: 'too-short' })).toThrow(/JWT_SECRET/);
  });

  it('rejects an out-of-range bcrypt cost', () => {
    expect(() => parseEnv({ ...validEnv, BCRYPT_SALT_ROUNDS: '99' })).toThrow(/BCRYPT_SALT_ROUNDS/);
  });

  it('rejects an empty CORS allowlist', () => {
    expect(() => parseEnv({ ...validEnv, CORS_ORIGINS: ' , ' })).toThrow(/CORS_ORIGINS/);
  });

  it('does not put secret values in the error message', () => {
    const secret = 'short-secret-value';

    expect(() => parseEnv({ ...validEnv, JWT_SECRET: secret })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(secret) }),
    );
  });
});
