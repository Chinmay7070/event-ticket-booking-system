import bcrypt from 'bcryptjs';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { runSeed, seedAdmin, seedDemoEvents } from '../../src/shared/database/seed.js';
import { createUser } from '../helpers/builders.js';
import { resetDatabase } from '../helpers/database.js';

const prisma = getPrisma();

// Fake credentials that exist only in this test file.
const adminInput = {
  email: 'admin@example.com',
  password: 'a-long-test-password-123',
  saltRounds: 4,
};

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('seedAdmin', () => {
  it('creates an ADMIN user with a bcrypt hash of the password', async () => {
    const result = await seedAdmin(prisma, adminInput);

    const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminInput.email } });
    expect(result).toEqual({ id: admin.id, email: adminInput.email, created: true });
    expect(admin.role).toBe('ADMIN');
    expect(admin.passwordHash).not.toContain(adminInput.password);
    await expect(bcrypt.compare(adminInput.password, admin.passwordHash)).resolves.toBe(true);
  });

  it('hashes with the requested number of salt rounds', async () => {
    await seedAdmin(prisma, { ...adminInput, saltRounds: 5 });

    const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminInput.email } });
    expect(bcrypt.getRounds(admin.passwordHash)).toBe(5);
  });

  it('stores the email trimmed and in lower case', async () => {
    await seedAdmin(prisma, { ...adminInput, email: '  Admin@Example.COM ' });

    await expect(prisma.user.count({ where: { email: 'admin@example.com' } })).resolves.toBe(1);
  });

  it('is idempotent: running twice creates one user and does not throw', async () => {
    await seedAdmin(prisma, adminInput);

    const second = await seedAdmin(prisma, adminInput);

    expect(second.created).toBe(false);
    await expect(prisma.user.count()).resolves.toBe(1);
  });

  it('leaves the password unchanged when the admin already exists', async () => {
    await seedAdmin(prisma, adminInput);
    const before = await prisma.user.findUniqueOrThrow({ where: { email: adminInput.email } });

    await seedAdmin(prisma, { ...adminInput, password: 'a-different-long-password-456' });

    const after = await prisma.user.findUniqueOrThrow({ where: { email: adminInput.email } });
    expect(after.passwordHash).toBe(before.passwordHash);
  });

  it('promotes an existing USER with that email to ADMIN without touching the password', async () => {
    const existing = await createUser(prisma, {
      email: adminInput.email,
      passwordHash: 'existing-hash',
    });

    const result = await seedAdmin(prisma, adminInput);

    const after = await prisma.user.findUniqueOrThrow({ where: { id: existing.id } });
    expect(result.created).toBe(false);
    expect(after.role).toBe('ADMIN');
    expect(after.passwordHash).toBe('existing-hash');
    await expect(prisma.user.count()).resolves.toBe(1);
  });

  describe('input validation', () => {
    it.each([undefined, '', '   '])(
      'throws a clear error for a missing email (%j)',
      async (email) => {
        await expect(seedAdmin(prisma, { ...adminInput, email })).rejects.toThrow(/ADMIN_EMAIL/);
      },
    );

    it('throws for an email that is not an email', async () => {
      await expect(seedAdmin(prisma, { ...adminInput, email: 'not-an-email' })).rejects.toThrow(
        /ADMIN_EMAIL/,
      );
    });

    it.each([undefined, ''])(
      'throws a clear error for a missing password (%j)',
      async (password) => {
        await expect(seedAdmin(prisma, { ...adminInput, password })).rejects.toThrow(
          /ADMIN_PASSWORD/,
        );
      },
    );

    it('throws for a password shorter than 12 characters, without echoing it', async () => {
      const shortPassword = 'short-pw-11';
      expect(shortPassword).toHaveLength(11);

      const error = await seedAdmin(prisma, { ...adminInput, password: shortPassword }).catch(
        (caught: unknown) => caught,
      );

      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toMatch(/at least 12 characters/);
      expect((error as Error).message).not.toContain(shortPassword);
    });

    it('accepts a password of exactly 12 characters', async () => {
      await expect(
        seedAdmin(prisma, { ...adminInput, password: '123456789012' }),
      ).resolves.toMatchObject({ created: true });
    });

    it.each([3, 16, 4.5])('throws for %s salt rounds', async (saltRounds) => {
      await expect(seedAdmin(prisma, { ...adminInput, saltRounds })).rejects.toThrow(
        /salt rounds/i,
      );
    });

    it('creates nothing when the input is invalid', async () => {
      await seedAdmin(prisma, { ...adminInput, password: 'short' }).catch(() => undefined);

      await expect(prisma.user.count()).resolves.toBe(0);
    });
  });
});

describe('seedDemoEvents', () => {
  const now = new Date('2030-01-01T00:00:00.000Z');

  it('creates about six upcoming events covering all four categories', async () => {
    const result = await seedDemoEvents(prisma, now);

    const events = await prisma.event.findMany();
    expect(result.created).toBe(events.length);
    expect(events.length).toBeGreaterThanOrEqual(6);
    expect(events.length).toBeLessThanOrEqual(8);
    expect(new Set(events.map((event) => event.category))).toEqual(
      new Set(['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE']),
    );
    for (const event of events) {
      expect(event.startsAt.getTime(), event.code).toBeGreaterThan(now.getTime());
    }
  });

  it('varies venues and prices', async () => {
    await seedDemoEvents(prisma, now);

    const events = await prisma.event.findMany();
    expect(new Set(events.map((event) => event.venue)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(events.map((event) => event.ticketPricePaise)).size).toBeGreaterThanOrEqual(4);
  });

  it('includes exactly one sold-out event so the UI can show a disabled Book button', async () => {
    await seedDemoEvents(prisma, now);

    const soldOut = await prisma.event.findMany({ where: { seatsAvailable: 0 } });
    expect(soldOut).toHaveLength(1);
    const others = await prisma.event.findMany({ where: { seatsAvailable: { gt: 0 } } });
    expect(others.length).toBeGreaterThanOrEqual(5);
  });

  it('is idempotent by event code', async () => {
    const first = await seedDemoEvents(prisma, now);

    const second = await seedDemoEvents(prisma, now);

    expect(second.created).toBe(0);
    await expect(prisma.event.count()).resolves.toBe(first.created);
  });

  it('does not overwrite an event that changed since it was seeded', async () => {
    await seedDemoEvents(prisma, now);
    const event = await prisma.event.findFirstOrThrow({ where: { seatsAvailable: { gt: 10 } } });
    await prisma.event.update({ where: { id: event.id }, data: { seatsAvailable: 7 } });

    await seedDemoEvents(prisma, now);

    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(after.seatsAvailable).toBe(7);
  });

  /** The wall clock in India as "YYYY-MM-DD HH:mm:ss". */
  const inIndia = (moment: Date) => moment.toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' });

  it('starts every event on the dot of an evening time in India', async () => {
    // 03:17:42 UTC is a quarter to nine in the morning in India.
    await seedDemoEvents(prisma, new Date('2030-01-01T03:17:42.500Z'));

    for (const event of await prisma.event.findMany()) {
      expect(inIndia(event.startsAt).slice(11), event.code).toMatch(/^(18|19):30:00$/);
      expect(event.startsAt.getUTCMilliseconds(), event.code).toBe(0);
    }
  });

  it('gives each event its own day, one to six weeks after the date in India', async () => {
    // 20:00 UTC on 1 January is already 2 January in India.
    await seedDemoEvents(prisma, new Date('2030-01-01T20:00:00.000Z'));

    const days = (await prisma.event.findMany())
      .map((event) => inIndia(event.startsAt).slice(0, 10))
      .sort();
    expect(new Set(days).size).toBe(days.length);
    expect(days[0]).toBe('2030-01-09');
    expect(days.at(-1)! <= '2030-02-13').toBe(true);
  });

  it('defaults to the current time', async () => {
    await seedDemoEvents(prisma);

    const events = await prisma.event.findMany();
    for (const event of events) {
      expect(event.startsAt.getTime()).toBeGreaterThan(Date.now());
    }
  });
});

describe('runSeed', () => {
  const env = {
    ADMIN_EMAIL: adminInput.email,
    ADMIN_PASSWORD: adminInput.password,
    BCRYPT_SALT_ROUNDS: '4',
  };

  it('seeds the admin and the demo events from environment values', async () => {
    await runSeed(prisma, env);

    await expect(prisma.user.count({ where: { role: 'ADMIN' } })).resolves.toBe(1);
    await expect(prisma.event.count()).resolves.toBeGreaterThanOrEqual(6);
  });

  it('can run twice in a row', async () => {
    await runSeed(prisma, env);
    const events = await prisma.event.count();

    await expect(runSeed(prisma, env)).resolves.toBeUndefined();

    await expect(prisma.user.count()).resolves.toBe(1);
    await expect(prisma.event.count()).resolves.toBe(events);
  });

  it('fails clearly when ADMIN_EMAIL or ADMIN_PASSWORD is missing', async () => {
    await expect(runSeed(prisma, { ...env, ADMIN_EMAIL: undefined })).rejects.toThrow(
      /ADMIN_EMAIL/,
    );
    await expect(runSeed(prisma, { ...env, ADMIN_PASSWORD: undefined })).rejects.toThrow(
      /ADMIN_PASSWORD/,
    );
  });

  it('uses 12 salt rounds when BCRYPT_SALT_ROUNDS is not set', async () => {
    await runSeed(prisma, { ...env, BCRYPT_SALT_ROUNDS: undefined });

    const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminInput.email } });
    expect(bcrypt.getRounds(admin.passwordHash)).toBe(12);
  });
});
