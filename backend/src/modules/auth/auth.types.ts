/** The roles a user can have. Mirrors the user_role enum in the database. */
export const ROLES = ['USER', 'ADMIN'] as const;

export type Role = (typeof ROLES)[number];

/** The identity the authenticate middleware attaches to a request (req.user). */
export interface AuthUser {
  id: string;
  role: Role;
}
