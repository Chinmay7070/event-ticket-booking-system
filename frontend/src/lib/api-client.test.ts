import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { API, server } from '../test/server';
import { ApiError, createApiClient } from './api-client';

function buildClient(token: string | null = null) {
  const onUnauthorized = vi.fn();
  const client = createApiClient({ baseUrl: API, getToken: () => token, onUnauthorized });
  return { client, onUnauthorized };
}

/** Answers GET /api/thing and records what was sent. */
function capture() {
  const seen: { url?: URL; authorization?: string | null } = {};
  server.use(
    http.get(`${API}/api/thing`, ({ request }) => {
      seen.url = new URL(request.url);
      seen.authorization = request.headers.get('authorization');
      return HttpResponse.json({ ok: true });
    }),
  );
  return seen;
}

const unauthorized = () =>
  HttpResponse.json(
    { error: { code: 'INVALID_TOKEN', message: 'Invalid or expired token' } },
    { status: 401 },
  );

describe('API client', () => {
  it('returns the JSON body and adds the Bearer token', async () => {
    const seen = capture();

    await expect(buildClient('abc.def').client.get('/api/thing')).resolves.toEqual({ ok: true });
    expect(seen.authorization).toBe('Bearer abc.def');
  });

  it('sends no Authorization header without a token', async () => {
    const seen = capture();

    await buildClient().client.get('/api/thing');

    expect(seen.authorization).toBeNull();
  });

  it('encodes query values and leaves out the undefined ones', async () => {
    const seen = capture();

    await buildClient().client.get('/api/thing', { name: 'a+b & c', page: 2, to: undefined });

    expect(seen.url?.searchParams.get('name')).toBe('a+b & c');
    expect(seen.url?.searchParams.get('page')).toBe('2');
    expect(seen.url?.searchParams.has('to')).toBe(false);
  });

  it('posts a body as JSON', async () => {
    let received: unknown;
    let contentType: string | null = null;
    server.use(
      http.post(`${API}/api/thing`, async ({ request }) => {
        contentType = request.headers.get('content-type');
        received = await request.json();
        return HttpResponse.json({ id: '1' }, { status: 201 });
      }),
    );

    await buildClient().client.post('/api/thing', { tickets: 2 });

    expect(contentType).toBe('application/json');
    expect(received).toEqual({ tickets: 2 });
  });

  it('puts a JSON body', async () => {
    let received: unknown;
    server.use(
      http.put(`${API}/api/thing`, async ({ request }) => {
        received = await request.json();
        return HttpResponse.json({ ok: true });
      }),
    );

    await buildClient().client.put('/api/thing', { name: 'New' });

    expect(received).toEqual({ name: 'New' });
  });

  it('accepts the empty answer to a delete', async () => {
    server.use(http.delete(`${API}/api/thing`, () => new HttpResponse(null, { status: 204 })));

    await expect(buildClient().client.delete('/api/thing')).resolves.toBeUndefined();
  });

  it('turns the error body into an ApiError', async () => {
    const details = [{ path: 'email', message: 'Enter a valid email address' }];
    server.use(
      http.post(`${API}/api/thing`, () =>
        HttpResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details } },
          { status: 400 },
        ),
      ),
    );

    const error = await buildClient()
      .client.post('/api/thing', {})
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details,
    });
  });

  it('still gives an ApiError when the error body is not the API shape', async () => {
    server.use(
      http.get(`${API}/api/thing`, () => new HttpResponse('<h1>Bad gateway</h1>', { status: 502 })),
    );

    await expect(buildClient().client.get('/api/thing')).rejects.toMatchObject({
      status: 502,
      code: 'UNKNOWN_ERROR',
    });
  });

  it('gives an ApiError when the server cannot be reached', async () => {
    server.use(http.get(`${API}/api/thing`, () => HttpResponse.error()));

    await expect(buildClient().client.get('/api/thing')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });

  it('reports a 401 so the session can be cleared', async () => {
    server.use(http.get(`${API}/api/thing`, unauthorized));
    const { client, onUnauthorized } = buildClient('expired');

    await expect(client.get('/api/thing')).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it.each(['/api/auth/login', '/api/auth/register'])(
    'does not treat a 401 from %s as a lost session',
    async (path) => {
      server.use(http.post(`${API}${path}`, unauthorized));
      const { client, onUnauthorized } = buildClient('old');

      await expect(client.post(path, {})).rejects.toBeInstanceOf(ApiError);
      expect(onUnauthorized).not.toHaveBeenCalled();
    },
  );

  it('ignores a late 401 for a token that has since been replaced', async () => {
    let token = 'first';
    server.use(
      http.get(`${API}/api/thing`, () => {
        token = 'second'; // signed in again while the request was in flight
        return unauthorized();
      }),
    );
    const onUnauthorized = vi.fn();
    const client = createApiClient({ baseUrl: API, getToken: () => token, onUnauthorized });

    await expect(client.get('/api/thing')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
