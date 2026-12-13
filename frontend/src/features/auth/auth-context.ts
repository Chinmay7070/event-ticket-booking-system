import { createContext, useContext } from 'react';
import type { ApiClient } from '../../lib/api-client';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
}

export type Session =
  | { status: 'restoring' }
  /** A token exists but the server did not answer, so we cannot tell yet. */
  | { status: 'unreachable'; message: string }
  /** signedOut is true only when the user chose to log out. */
  | { status: 'anonymous'; signedOut: boolean }
  | { status: 'authenticated'; user: User };

export interface Credentials {
  email: string;
  password: string;
}

export interface Registration extends Credentials {
  name: string;
}

export interface AuthContextValue {
  session: Session;
  /** The API client bound to this session. */
  api: ApiClient;
  login: (credentials: Credentials) => Promise<void>;
  register: (registration: Registration) => Promise<void>;
  logout: () => void;
  /** Tries to restore the session again after it was unreachable. */
  retry: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth() needs an AuthProvider above it');
  }
  return context;
}
