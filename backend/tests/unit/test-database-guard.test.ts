import { describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl, resetDatabase } from '../helpers/database.js';

const testUrl = 'postgresql://user:secret-pw@localhost:5432/ticket_booking_test';
const devUrl = 'postgresql://user:secret-pw@localhost:5432/ticket_booking_dev';

describe('assertTestDatabaseUrl', () => {
  it('accepts a database whose name ends in _test', () => {
    expect(() => assertTestDatabaseUrl(testUrl)).not.toThrow();
  });

  it('ignores query parameters when reading the database name', () => {
    expect(() => assertTestDatabaseUrl(`${testUrl}?schema=public`)).not.toThrow();
  });

  it.each([
    ['a dev database', devUrl],
    ['a name that only contains "test"', 'postgresql://u:p@localhost:5432/test_data'],
    ['a name where _test is not the suffix', 'postgresql://u:p@localhost:5432/app_test_backup'],
    ['a missing database name', 'postgresql://u:p@localhost:5432'],
    ['an empty value', ''],
    ['an undefined value', undefined],
    ['text that is not a URL', 'not-a-url'],
  ])('refuses %s', (_label, url) => {
    expect(() => assertTestDatabaseUrl(url)).toThrow(/refus/i);
  });

  it('never puts the password in the error message', () => {
    expect(() => assertTestDatabaseUrl(devUrl)).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('secret-pw') }),
    );
  });
});

describe('resetDatabase', () => {
  function fakePrisma() {
    return {
      $queryRawUnsafe: vi.fn().mockResolvedValue([{ tablename: 'users' }, { tablename: 'events' }]),
      $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    };
  }

  it('does nothing and throws when DATABASE_URL points at a non-test database', async () => {
    const prisma = fakePrisma();

    await expect(resetDatabase(prisma, devUrl)).rejects.toThrow(/refus/i);

    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it('truncates every table it finds on a test database', async () => {
    const prisma = fakePrisma();

    await resetDatabase(prisma, testUrl);

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledTimes(1);
    const statement = prisma.$executeRawUnsafe.mock.calls[0]?.[0] as string;
    expect(statement).toContain('TRUNCATE TABLE');
    expect(statement).toContain('"users"');
    expect(statement).toContain('"events"');
    expect(statement).toContain('CASCADE');
  });

  it('never touches the Prisma migrations table', async () => {
    const prisma = fakePrisma();

    await resetDatabase(prisma, testUrl);

    const query = prisma.$queryRawUnsafe.mock.calls[0]?.[0] as string;
    expect(query).toContain('_prisma_migrations');
    expect(query).toMatch(/<>|!=|NOT/i);
  });

  it('reads DATABASE_URL from the environment by default', async () => {
    const prisma = fakePrisma();

    // Vitest's test environment points DATABASE_URL at the _test database.
    await expect(resetDatabase(prisma)).resolves.toBeUndefined();
  });
});
