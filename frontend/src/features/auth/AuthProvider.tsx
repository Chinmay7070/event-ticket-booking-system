import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError, createApiClient } from '../../lib/api-client';
import { API_URL } from '../../lib/config';
import { AuthContext } from './auth-context';
import type { AuthContextValue, Session, User } from './auth-context';
import { clearToken, readToken, writeToken } from './token-storage';

interface AuthResponse {
  token: string;
  user: User;
}

const initialSession = (): Session =>
  readToken() ? { status: 'restoring' } : { status: 'anonymous', signedOut: false };

/** Owns the session and hands out the API client that carries it. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(initialSession);
  const [attempt, setAttempt] = useState(0);

  const endSession = useCallback(
    (signedOut: boolean) => {
      clearToken();
      // Cached responses belong to the account that fetched them.
      queryClient.clear();
      setSession({ status: 'anonymous', signedOut });
    },
    [queryClient],
  );

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: API_URL,
        getToken: readToken,
        onUnauthorized: () => endSession(false),
      }),
    [endSession],
  );

  // Restores the session on load, and again on retry().
  useEffect(() => {
    if (!readToken()) {
      return;
    }
    let current = true;
    api.get<{ user: User }>('/api/auth/me').then(
      ({ user }) => {
        if (current) {
          setSession({ status: 'authenticated', user });
        }
      },
      (error: unknown) => {
        // A 401 has already ended the session through onUnauthorized.
        if (current && !(error instanceof ApiError && error.status === 401)) {
          const message = error instanceof Error ? error.message : 'Something went wrong.';
          setSession({ status: 'unreachable', message });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [api, attempt]);

  const value = useMemo<AuthContextValue>(() => {
    async function startSession(path: string, body: object) {
      const { token, user } = await api.post<AuthResponse>(path, body);
      queryClient.clear();
      writeToken(token);
      setSession({ status: 'authenticated', user });
    }

    return {
      session,
      api,
      login: (credentials) => startSession('/api/auth/login', credentials),
      register: (registration) => startSession('/api/auth/register', registration),
      logout: () => endSession(true),
      retry: () => {
        setSession({ status: 'restoring' });
        setAttempt((count) => count + 1);
      },
    };
  }, [session, api, queryClient, endSession]);

  return <AuthContext value={value}>{children}</AuthContext>;
}
