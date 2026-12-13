import { setupServer } from 'msw/node';

/** The mock API. Each test adds the handlers it needs with server.use(). */
export const server = setupServer();

/** Matches VITE_API_URL in vite.config.ts. */
export const API = 'http://api.test';
