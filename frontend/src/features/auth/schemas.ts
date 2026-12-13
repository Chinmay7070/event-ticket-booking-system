import { z } from 'zod';

/** The same limits as the server (docs/api.md), so errors appear before submitting. */

/** bcrypt reads only the first 72 bytes, so the server refuses longer passwords. */
const withinByteLimit = (password: string) => new TextEncoder().encode(password).length <= 72;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email must be at most 254 characters')
  .pipe(z.email('Enter a valid email address'));

export const loginSchema = z.object({
  email,
  // No minimum here: a short wrong password gets the same answer as any other.
  password: z
    .string()
    .min(1, 'Password is required')
    .refine(withinByteLimit, 'Password is too long'),
});

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .refine(withinByteLimit, 'Password is too long'),
});
