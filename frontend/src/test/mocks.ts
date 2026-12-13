import { http, HttpResponse } from 'msw';
import { TOKEN_KEY } from './fixtures';
import { API, server } from './server';

/** The API's error body. */
export const apiError = (status: number, code: string, message: string, details?: unknown) =>
  HttpResponse.json({ error: { code, message, details } }, { status });

/** A stored token whose owner GET /api/auth/me returns. */
export function signedInAs(user: object, token = 'stored-token') {
  window.localStorage.setItem(TOKEN_KEY, token);
  server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json({ user })));
}
