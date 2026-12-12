import bcrypt from 'bcryptjs';

/** What the auth service needs from a password hasher. Tests pass a fake. */
export interface PasswordHasher {
  hash(plainPassword: string): Promise<string>;
  compare(plainPassword: string, passwordHash: string): Promise<boolean>;
}

const MIN_SALT_ROUNDS = 4;
// Same ceiling as BCRYPT_SALT_ROUNDS in the env schema; higher costs take minutes per hash.
const MAX_SALT_ROUNDS = 15;

/**
 * Wraps bcryptjs. The cost (salt rounds) comes from config (BCRYPT_SALT_ROUNDS),
 * so production can use 12 while the test suite uses a low value to stay fast.
 * bcrypt only reads the first 72 bytes of a password, which is why the request
 * schemas cap passwords at 72 bytes.
 */
export function createPasswordHasher(saltRounds: number): PasswordHasher {
  if (
    !Number.isInteger(saltRounds) ||
    saltRounds < MIN_SALT_ROUNDS ||
    saltRounds > MAX_SALT_ROUNDS
  ) {
    throw new Error(
      `Salt rounds must be a whole number from ${MIN_SALT_ROUNDS} to ${MAX_SALT_ROUNDS}`,
    );
  }

  return {
    hash: (plainPassword) => bcrypt.hash(plainPassword, saltRounds),
    // The cost is stored inside the hash, so old hashes keep verifying after a config change.
    compare: (plainPassword, passwordHash) => bcrypt.compare(plainPassword, passwordHash),
  };
}
