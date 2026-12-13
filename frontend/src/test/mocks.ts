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

/**
 * Serves the list and search endpoints and records every request. `respond` is
 * asked each time, so a test can change what the API holds.
 */
export function serveEvents(respond: (url: URL) => { events: object[]; total?: number }) {
  const requests: URL[] = [];
  const handler = ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    requests.push(url);
    const { events, total = events.length } = respond(url);
    const page = Number(url.searchParams.get('page'));
    const pageSize = Number(url.searchParams.get('pageSize'));
    return HttpResponse.json({
      events,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    });
  };
  server.use(http.get(`${API}/api/events`, handler), http.get(`${API}/api/events/search`, handler));
  return requests;
}

/** Serves GET /api/bookings/me like serveEvents() does for events. */
export function serveBookings(respond: (url: URL) => { bookings: object[]; total?: number }) {
  const requests: URL[] = [];
  server.use(
    http.get(`${API}/api/bookings/me`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const { bookings, total = bookings.length } = respond(url);
      const page = Number(url.searchParams.get('page'));
      const pageSize = Number(url.searchParams.get('pageSize'));
      return HttpResponse.json({
        bookings,
        pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      });
    }),
  );
  return requests;
}
