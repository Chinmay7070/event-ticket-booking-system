import { afterAll, describe, expect, it } from 'vitest';
import {
  createPrismaClient,
  disconnectPrisma,
  getPrisma,
} from '../../src/shared/database/prisma.js';

describe('shared Prisma client', () => {
  afterAll(async () => {
    await disconnectPrisma();
  });

  it('returns one shared instance', () => {
    expect(getPrisma()).toBe(getPrisma());
  });

  it('connects to the database named in DATABASE_URL', async () => {
    const rows = await getPrisma().$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;

    expect(rows[0]?.name.endsWith('_test')).toBe(true);
  });

  it('creates a fresh instance after disconnectPrisma()', async () => {
    const before = getPrisma();

    await disconnectPrisma();
    const after = getPrisma();

    expect(after).not.toBe(before);
    await expect(after.$queryRaw`SELECT 1 AS ok`).resolves.toEqual([{ ok: 1 }]);
  });

  it('disconnectPrisma() is safe to call when nothing is connected', async () => {
    await disconnectPrisma();

    await expect(disconnectPrisma()).resolves.toBeUndefined();
  });

  it('createPrismaClient() builds an independent client for scripts such as the seed', async () => {
    const client = createPrismaClient(process.env.DATABASE_URL as string);

    expect(client).not.toBe(getPrisma());
    await expect(client.$queryRaw`SELECT 1 AS ok`).resolves.toEqual([{ ok: 1 }]);
    await client.$disconnect();
  });
});
