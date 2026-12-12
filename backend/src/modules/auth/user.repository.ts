import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { isUniqueViolation } from '../../shared/database/db-errors.js';
import type { Role } from './auth.types.js';

/** A user as the auth service sees it. It includes the hash, so never send it to a client. */
export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

/** Fields needed to create a user. There is no role: new accounts are always USER. */
export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
}

/** What the auth service needs from storage. Unit tests pass a fake. */
export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  /** Throws DuplicateEmailError when the email is already registered. */
  create(user: NewUser): Promise<UserRecord>;
}

/** Raised by create() when the unique index on users.email rejects the insert. */
export class DuplicateEmailError extends Error {
  constructor() {
    super('A user with this email already exists');
    this.name = 'DuplicateEmailError';
  }
}

const userFields = { id: true, name: true, email: true, passwordHash: true, role: true } as const;

/** Prisma implementation. Only repositories talk to the database. */
export function createUserRepository(prisma: PrismaClient): UserRepository {
  return {
    findByEmail: (email) => prisma.user.findUnique({ where: { email }, select: userFields }),

    async findById(id) {
      // A column of type uuid makes Postgres throw on any other text. A bad id
      // simply means "no such user", so answer null instead of a 500.
      if (!z.uuid().safeParse(id).success) {
        return null;
      }
      return prisma.user.findUnique({ where: { id }, select: userFields });
    },

    async create(user) {
      try {
        return await prisma.user.create({ data: user, select: userFields });
      } catch (error) {
        // Two requests can both pass an "is the email free?" check; the unique
        // index is what decides the race.
        if (isUniqueViolation(error)) {
          throw new DuplicateEmailError();
        }
        throw error;
      }
    },
  };
}
