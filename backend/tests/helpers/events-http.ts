import { getConfig } from '../../src/config/env.js';
import type { Role } from '../../src/modules/auth/auth.types.js';
import { createTokenService } from '../../src/modules/auth/token-service.js';

const config = getConfig();
const tokens = createTokenService({ secret: config.jwtSecret, expiresIn: config.jwtExpiresIn });

/** An id that belongs to no user row. */
const NOBODY = '5f1c2f9e-3a77-4a52-9d1e-0c2b7a1d9e11';

/**
 * An Authorization header for a signed-in USER or ADMIN. authenticate() reads
 * the role from the token, so the events routes need no user row. Bookings do:
 * pass the id of a real user.
 */
export const bearer = (role: Role, userId: string = NOBODY) =>
  `Bearer ${tokens.sign({ sub: userId, role })}`;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A date relative to the real clock, which the app under test uses. */
export const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS);
