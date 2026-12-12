import { vi } from 'vitest';
import type { Role } from '../../src/modules/auth/auth.types.js';
import type { PasswordHasher } from '../../src/modules/auth/password-hasher.js';
import type { TokenPayload, TokenService } from '../../src/modules/auth/token-service.js';
import {
  DuplicateEmailError,
  type NewUser,
  type UserRecord,
  type UserRepository,
} from '../../src/modules/auth/user.repository.js';
import { AppError } from '../../src/shared/errors/app-error.js';

/** Fakes for unit-testing services and middleware without a database or real crypto. */

export interface FakeUserRepository extends UserRepository {
  /** Every record, in insertion order. */
  readonly records: UserRecord[];
  /** Adds a ready-made user, e.g. an admin that "already exists". */
  seed(user: Partial<UserRecord> & Pick<UserRecord, 'email'>): UserRecord;
}

let idCounter = 0;

export function createFakeUserRepository(): FakeUserRepository {
  const records: UserRecord[] = [];

  const addRecord = (user: Partial<UserRecord> & Pick<UserRecord, 'email'>): UserRecord => {
    const record: UserRecord = {
      id: `00000000-0000-4000-8000-${String(++idCounter).padStart(12, '0')}`,
      name: 'Existing User',
      passwordHash: 'hashed:existing-password',
      role: 'USER',
      ...user,
    };
    records.push(record);
    return record;
  };

  return {
    records,
    seed: addRecord,
    findByEmail: vi.fn(async (email: string) => records.find((r) => r.email === email) ?? null),
    findById: vi.fn(async (id: string) => records.find((r) => r.id === id) ?? null),
    create: vi.fn(async (user: NewUser) => {
      if (records.some((r) => r.email === user.email)) {
        throw new DuplicateEmailError();
      }
      return addRecord(user);
    }),
  };
}

/** "Hashes" by prefixing, so tests can predict hashes and count compare() calls. */
export function createFakePasswordHasher(): PasswordHasher {
  return {
    hash: vi.fn(async (plain: string) => `hashed:${plain}`),
    compare: vi.fn(async (plain: string, hash: string) => hash === `hashed:${plain}`),
  };
}

/** Tokens look like "token:<sub>:<role>"; verify() reverses that. */
export function createFakeTokenService(): TokenService {
  return {
    sign: vi.fn((payload: TokenPayload) => `token:${payload.sub}:${payload.role}`),
    verify: vi.fn((token: string) => {
      const [prefix, sub, role] = token.split(':');
      if (prefix !== 'token' || !sub || (role !== 'USER' && role !== 'ADMIN')) {
        throw AppError.unauthorized('Invalid or expired token');
      }
      return { sub, role: role as Role };
    }),
  };
}
