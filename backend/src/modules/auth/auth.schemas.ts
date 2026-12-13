import { z } from 'zod';
import { hasNoNullCharacter } from '../../shared/utils/text.js';

const MIN_PASSWORD_LENGTH = 8;
/** bcrypt only reads the first 72 bytes, so anything longer would be silently ignored. */
const MAX_PASSWORD_BYTES = 72;
/** The longest email address allowed by RFC 5321. */
const MAX_EMAIL_LENGTH = 254;

/** Trimmed and lower-cased, so "Asha@Example.com " and "asha@example.com" are the same account. */
const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(MAX_EMAIL_LENGTH, `Email must be at most ${MAX_EMAIL_LENGTH} characters`)
  .pipe(z.email('Enter a valid email address'));

/** Passwords are never trimmed or changed: every character the user typed counts. */
const passwordBase = z.string({ error: 'Password is required' });

const withinByteLimit = (password: string) =>
  Buffer.byteLength(password, 'utf8') <= MAX_PASSWORD_BYTES;

const byteLimitMessage = `Password must be at most ${MAX_PASSWORD_BYTES} bytes`;

/**
 * Body of POST /api/auth/register. There is deliberately no role field: z.object
 * strips unknown keys, so a client that sends role: "ADMIN" is ignored.
 */
export const registerSchema = z.object({
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters')
    .refine(hasNoNullCharacter, 'Name contains an invalid character'),
  email: emailSchema,
  password: passwordBase
    .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`)
    .refine(withinByteLimit, byteLimitMessage),
});

/**
 * Body of POST /api/auth/login. The registration minimum is not enforced here:
 * a short wrong password should get the same 401 as any other wrong password.
 * The byte limit still applies, because no account can have a longer password.
 */
export const loginSchema = z.object({
  email: emailSchema,
  password: passwordBase.min(1, 'Password is required').refine(withinByteLimit, byteLimitMessage),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
