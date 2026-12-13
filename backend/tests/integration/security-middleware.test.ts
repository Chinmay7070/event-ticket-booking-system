import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { buildTestConfig } from '../helpers/test-config.js';

const allowedOrigin = 'http://localhost:5173';

function buildApp() {
  return createApp({ config: buildTestConfig({ corsOrigins: [allowedOrigin] }) });
}

describe('helmet', () => {
  it('sets security headers and hides the framework', async () => {
    const response = await request(buildApp()).get('/api/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});

describe('CORS allowlist', () => {
  it('allows an origin that is on the list', async () => {
    const response = await request(buildApp()).get('/api/health').set('Origin', allowedOrigin);

    expect(response.headers['access-control-allow-origin']).toBe(allowedOrigin);
  });

  it('does not grant access to an origin that is not on the list', async () => {
    const response = await request(buildApp())
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers a preflight request from an allowed origin', async () => {
    const response = await request(buildApp())
      .options('/api/events')
      .set('Origin', allowedOrigin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(allowedOrigin);
    expect(response.headers['access-control-allow-headers']).toMatch(/authorization/i);
  });
});

describe('JSON body handling', () => {
  it('rejects a body over the size limit with 413 in the standard shape', async () => {
    const hugeBody = { note: 'x'.repeat(200 * 1024) };

    const response = await request(buildApp()).post('/api/anything').send(hugeBody);

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('rejects malformed JSON with 400 in the standard shape', async () => {
    const response = await request(buildApp())
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{"tickets": ');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
    // The parser's message can echo input, so the response must stay generic.
    expect(response.body.error.message).toBe('Request body is not valid JSON');
  });
});

/** Errors the body parser raises itself are the client's fault, so they stay 4xx. */
describe('request bodies the parser cannot read', () => {
  const post = () =>
    request(buildApp()).post('/api/anything').set('Content-Type', 'application/json');

  it('answers 415 for an unsupported charset', async () => {
    const response = await request(buildApp())
      .post('/api/anything')
      .set('Content-Type', 'application/json; charset=latin1')
      .send('{}');

    expect(response.status).toBe(415);
    expect(response.body).toEqual({
      error: {
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Unsupported charset or content encoding',
      },
    });
  });

  it('answers 415 for an unsupported content encoding', async () => {
    const response = await post().set('Content-Encoding', 'compress').send('{}');

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('keeps the 400 status of a body that does not match its declared encoding', async () => {
    const response = await post().set('Content-Encoding', 'gzip').send('{}');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'BAD_REQUEST', message: 'The request body could not be read' },
    });
  });
});
