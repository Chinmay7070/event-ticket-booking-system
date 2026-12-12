import { randomUUID } from 'node:crypto';
import { AppError } from '../../shared/errors/app-error.js';
import type { Role } from './auth.types.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import type { PasswordHasher } from './password-hasher.js';
import type { TokenService } from './token-service.js';
import { DuplicateEmailError } from './user.repository.js';
import type { UserRecord, UserRepository } from './user.repository.js';

/** A user as sent to clients. It has no password hash, by construction. */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export interface AuthService {
  register(input: RegisterInput): Promise<AuthResult>;
  login(input: LoginInput): Promise<AuthResult>;
  /** The user behind a verified token, loaded fresh from storage. */
  getCurrentUser(userId: string): Promise<PublicUser>;
}

export interface AuthServiceDependencies {
  users: UserRepository;
  hasher: PasswordHasher;
  tokens: TokenService;
}

/** Copies only the safe fields, so a new column can never leak by accident. */
function toPublicUser(user: UserRecord): PublicUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

/** One message for a wrong email and a wrong password, so neither can be told apart. */
const invalidCredentials = () =>
  AppError.unauthorized('Invalid email or password', { code: 'INVALID_CREDENTIALS' });

const emailTaken = () =>
  AppError.conflict('An account with this email already exists', { code: 'EMAIL_TAKEN' });

/**
 * Registration, login and "who am I" rules. Everything it needs comes in
 * through the constructor, so unit tests can pass fakes.
 */
export function createAuthService({ users, hasher, tokens }: AuthServiceDependencies): AuthService {
  const issueToken = (user: UserRecord) => tokens.sign({ sub: user.id, role: user.role });

  // A real hash made with the configured cost, computed once up front. Login
  // compares against it when the email is unknown, so that path costs as much
  // time as a real check and response time does not reveal registered emails.
  const dummyHash = hasher.hash(randomUUID());
  // If hashing ever failed, login awaits (and reports) it; this only stops an
  // unhandled-rejection crash while nobody is waiting yet.
  dummyHash.catch(() => undefined);

  return {
    async register({ name, email, password }) {
      if (await users.findByEmail(email)) {
        throw emailTaken();
      }

      const passwordHash = await hasher.hash(password);
      let user: UserRecord;
      try {
        // No role is passed: the database default (USER) is the only possible outcome.
        user = await users.create({ name, email, passwordHash });
      } catch (error) {
        // Another request registered the same email between the check and the insert.
        if (error instanceof DuplicateEmailError) {
          throw emailTaken();
        }
        throw error;
      }

      return { token: issueToken(user), user: toPublicUser(user) };
    },

    async login({ email, password }) {
      const user = await users.findByEmail(email);

      // Always run exactly one compare, whether or not the email exists.
      const passwordMatches = await hasher.compare(
        password,
        user?.passwordHash ?? (await dummyHash),
      );
      if (!user || !passwordMatches) {
        throw invalidCredentials();
      }

      return { token: issueToken(user), user: toPublicUser(user) };
    },

    async getCurrentUser(userId) {
      const user = await users.findById(userId);
      if (!user) {
        // The token was valid but its account is gone. Same answer as any bad token.
        throw AppError.unauthorized('Invalid or expired token', { code: 'INVALID_TOKEN' });
      }
      return toPublicUser(user);
    },
  };
}
