import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { createPasswordHasher } from '../../../src/modules/auth/password-hasher.js';

// Fake password that exists only in this test file.
const password = 'correct horse battery staple';

describe('createPasswordHasher', () => {
  it('produces a bcrypt hash that does not contain the password', async () => {
    const hasher = createPasswordHasher(4);

    const hash = await hasher.hash(password);

    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(hash).not.toContain(password);
  });

  it('uses the configured number of salt rounds', async () => {
    const hash = await createPasswordHasher(5).hash(password);

    expect(bcrypt.getRounds(hash)).toBe(5);
  });

  it('salts every hash, so hashing the same password twice differs', async () => {
    const hasher = createPasswordHasher(4);

    const [first, second] = await Promise.all([hasher.hash(password), hasher.hash(password)]);

    expect(first).not.toBe(second);
  });

  it('accepts the right password', async () => {
    const hasher = createPasswordHasher(4);
    const hash = await hasher.hash(password);

    await expect(hasher.compare(password, hash)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hasher = createPasswordHasher(4);
    const hash = await hasher.hash(password);

    await expect(hasher.compare('another password', hash)).resolves.toBe(false);
  });

  it('verifies hashes made with a different cost than the configured one', async () => {
    const hash = await createPasswordHasher(5).hash(password);

    await expect(createPasswordHasher(4).compare(password, hash)).resolves.toBe(true);
  });

  it('rejects a salt-round setting outside bcrypt limits', () => {
    expect(() => createPasswordHasher(3)).toThrow(/salt rounds/i);
    expect(() => createPasswordHasher(31)).toThrow(/salt rounds/i);
    expect(() => createPasswordHasher(10.5)).toThrow(/salt rounds/i);
  });
});
