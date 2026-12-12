import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  DuplicateEmailError,
  createUserRepository,
} from '../../src/modules/auth/user.repository.js';
import { disconnectPrisma, getPrisma } from '../../src/shared/database/prisma.js';
import { createUser } from '../helpers/builders.js';
import { resetDatabase } from '../helpers/database.js';

const prisma = getPrisma();
const users = createUserRepository(prisma);

const newUser = {
  name: 'Asha Rao',
  email: 'asha@example.com',
  passwordHash: 'not-a-real-hash',
};

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await disconnectPrisma();
});

describe('create', () => {
  it('stores the user with a generated id and the USER role', async () => {
    const created = await users.create(newUser);

    expect(created).toEqual({ id: expect.any(String), role: 'USER', ...newUser });
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored.email).toBe(newUser.email);
    expect(stored.role).toBe('USER');
  });

  it('throws DuplicateEmailError when the email is already taken', async () => {
    await users.create(newUser);

    await expect(users.create({ ...newUser, name: 'Someone Else' })).rejects.toBeInstanceOf(
      DuplicateEmailError,
    );
    await expect(prisma.user.count()).resolves.toBe(1);
  });

  it('lets exactly one of two simultaneous inserts of the same email win', async () => {
    const results = await Promise.allSettled([users.create(newUser), users.create(newUser)]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toBeInstanceOf(DuplicateEmailError);
    await expect(prisma.user.count()).resolves.toBe(1);
  });
});

describe('findByEmail', () => {
  it('returns the user with its password hash and role', async () => {
    const admin = await createUser(prisma, { ...newUser, role: 'ADMIN' });

    await expect(users.findByEmail(newUser.email)).resolves.toEqual({
      id: admin.id,
      name: newUser.name,
      email: newUser.email,
      passwordHash: newUser.passwordHash,
      role: 'ADMIN',
    });
  });

  it('returns null for an unknown email', async () => {
    await expect(users.findByEmail('nobody@example.com')).resolves.toBeNull();
  });
});

describe('findById', () => {
  it('returns the user', async () => {
    const created = await createUser(prisma, newUser);

    await expect(users.findById(created.id)).resolves.toEqual({
      id: created.id,
      name: newUser.name,
      email: newUser.email,
      passwordHash: newUser.passwordHash,
      role: 'USER',
    });
  });

  it('returns null for an id that does not exist', async () => {
    await expect(users.findById('5f1c2f9e-3a77-4a52-9d1e-0c2b7a1d9e11')).resolves.toBeNull();
  });

  it('returns null, instead of failing, for an id that is not a UUID', async () => {
    await expect(users.findById('not-a-uuid')).resolves.toBeNull();
  });
});
