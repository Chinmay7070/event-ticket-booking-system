import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { AppError } from '../../shared/errors/app-error.js';
import { ROLES } from './auth.types.js';
import type { Role } from './auth.types.js';

/** The claims the API puts in a token: the user id (sub) and the role. */
export interface TokenPayload {
  sub: string;
  role: Role;
}

/** What the auth service and the authenticate middleware need from a token signer. */
export interface TokenService {
  sign(payload: TokenPayload): string;
  /** Returns the payload of a valid token, or throws a 401 AppError. */
  verify(token: string): TokenPayload;
}

export interface TokenServiceSettings {
  secret: string;
  /** A number followed by s, m, h or d, for example 15m or 1h. */
  expiresIn: string;
}

/** The only algorithm used to sign and the only one accepted when verifying. */
const ALGORITHM = 'HS256';

const SECONDS_PER_UNIT = { s: 1, m: 60, h: 3600, d: 86_400 } as const;

/** Claims are checked after the signature, because a valid signature does not prove the shape. */
const payloadSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(ROLES),
});

function toSeconds(expiresIn: string): number {
  const match = /^(\d+)([smhd])$/.exec(expiresIn);
  if (!match) {
    throw new Error('Token expiry must look like 15m, 1h or 7d');
  }
  const [, amount, unit] = match as unknown as [string, string, keyof typeof SECONDS_PER_UNIT];
  return Number(amount) * SECONDS_PER_UNIT[unit];
}

/**
 * Signs and verifies JWTs with one shared secret (JWT_SECRET) and HS256.
 * verify() pins the algorithm list, so tokens using "none" or any other
 * algorithm are refused. Every failure produces the same message, so a caller
 * cannot learn whether a token was expired, forged or malformed.
 */
export function createTokenService({ secret, expiresIn }: TokenServiceSettings): TokenService {
  if (secret.length === 0) {
    throw new Error('A JWT secret is required');
  }
  const expiresInSeconds = toSeconds(expiresIn);

  return {
    sign(payload) {
      return jwt.sign({ role: payload.role }, secret, {
        algorithm: ALGORITHM,
        subject: payload.sub,
        expiresIn: expiresInSeconds,
      });
    },

    verify(token) {
      const invalid = () =>
        AppError.unauthorized('Invalid or expired token', { code: 'INVALID_TOKEN' });

      let claims: string | jwt.JwtPayload;
      try {
        claims = jwt.verify(token, secret, { algorithms: [ALGORITHM] });
      } catch {
        throw invalid();
      }

      const parsed = payloadSchema.safeParse(claims);
      if (!parsed.success) {
        throw invalid();
      }
      return { sub: parsed.data.sub, role: parsed.data.role };
    },
  };
}
