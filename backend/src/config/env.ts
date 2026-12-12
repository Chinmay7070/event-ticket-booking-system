import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

/** Parses a comma-separated list, dropping blanks and surrounding spaces. */
const commaSeparatedList = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  )
  .pipe(z.array(z.string()).min(1, 'must list at least one origin'));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  DATABASE_URL: z.string().min(1, 'is required'),
  TEST_DATABASE_URL: z.string().min(1).optional(),
  // 32 characters is the floor for an HMAC signing secret.
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  // A number followed by s, m, h or d, for example 15m, 1h or 7d.
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, 'must look like 15m, 1h or 7d')
    .default('1h'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  CORS_ORIGINS: commaSeparatedList,
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900_000),
});

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  logLevel: (typeof LOG_LEVELS)[number];
  databaseUrl: string;
  testDatabaseUrl: string | undefined;
  jwtSecret: string;
  jwtExpiresIn: string;
  bcryptSaltRounds: number;
  corsOrigins: string[];
  authRateLimitMax: number;
  authRateLimitWindowMs: number;
}

/**
 * Validates an environment object and returns a typed config.
 * Throws one error listing every problem so a misconfigured deploy fails
 * at startup. Only variable names and rules appear in the message, never the
 * values, so secrets cannot leak into logs.
 */
export function parseEnv(env: Record<string, string | undefined>): AppConfig {
  const result = envSchema.safeParse(env);

  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${problems}`);
  }

  const data = result.data;
  return {
    nodeEnv: data.NODE_ENV,
    port: data.PORT,
    logLevel: data.LOG_LEVEL,
    databaseUrl: data.DATABASE_URL,
    testDatabaseUrl: data.TEST_DATABASE_URL,
    jwtSecret: data.JWT_SECRET,
    jwtExpiresIn: data.JWT_EXPIRES_IN,
    bcryptSaltRounds: data.BCRYPT_SALT_ROUNDS,
    corsOrigins: data.CORS_ORIGINS,
    authRateLimitMax: data.AUTH_RATE_LIMIT_MAX,
    authRateLimitWindowMs: data.AUTH_RATE_LIMIT_WINDOW_MS,
  };
}

let cachedConfig: AppConfig | undefined;

/** Reads process.env once and caches the validated result. */
export function getConfig(): AppConfig {
  cachedConfig ??= parseEnv(process.env);
  return cachedConfig;
}
