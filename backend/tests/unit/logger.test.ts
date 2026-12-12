import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/shared/logger/logger.js';

/** Collects what pino writes so the test can inspect the JSON lines. */
function captureLogger(level: 'info' | 'silent' = 'info') {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  const logger = createLogger({ level, stream });
  return { logger, lines, output: () => lines.join('') };
}

describe('createLogger', () => {
  it('writes structured JSON lines', () => {
    const { logger, lines } = captureLogger();

    logger.info({ eventId: 'evt_1' }, 'event created');

    const entry = JSON.parse(lines[0] ?? '{}');
    expect(entry).toMatchObject({ eventId: 'evt_1', msg: 'event created' });
  });

  it('respects the configured level', () => {
    const { logger, lines } = captureLogger('silent');

    logger.info('nobody should see this');

    expect(lines).toHaveLength(0);
  });

  it.each([
    ['password', { password: 'hunter2' }],
    ['a nested password', { body: { password: 'hunter2' } }],
    ['passwordHash', { user: { passwordHash: 'hunter2' } }],
    ['token', { token: 'hunter2' }],
    ['accessToken', { accessToken: 'hunter2' }],
    ['the authorization header', { req: { headers: { authorization: 'Bearer hunter2' } } }],
    ['the cookie header', { req: { headers: { cookie: 'session=hunter2' } } }],
    ['a top-level authorization', { authorization: 'Bearer hunter2' }],
  ])('redacts %s', (_label, payload) => {
    const { logger, output } = captureLogger();

    logger.info(payload, 'sensitive data');

    expect(output()).not.toContain('hunter2');
    expect(output()).toContain('[REDACTED]');
  });

  it('keeps non-sensitive fields next to redacted ones', () => {
    const { logger, lines } = captureLogger();

    logger.info({ email: 'jane@example.com', password: 'hunter2' }, 'login attempt');

    const entry = JSON.parse(lines[0] ?? '{}');
    expect(entry.email).toBe('jane@example.com');
    expect(entry.password).toBe('[REDACTED]');
  });
});
