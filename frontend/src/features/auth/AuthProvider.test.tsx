import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ADMIN, TOKEN_KEY, USER } from '../../test/fixtures';
import { apiError, signedInAs } from '../../test/mocks';
import { renderWithProviders } from '../../test/render';
import { API, server } from '../../test/server';
import { useAuth } from './auth-context';
import { AdminRoute, ProtectedRoute } from './guards';

function LoginScreen() {
  const { login } = useAuth();
  const from = (useLocation().state as { from?: string } | null)?.from;
  return (
    <>
      <h1>Login screen</h1>
      <p>from: {from ?? 'nowhere'}</p>
      <button onClick={() => void login({ email: USER.email, password: 'secret-password' })}>
        Sign in
      </button>
    </>
  );
}

function Home() {
  const { session, api, logout } = useAuth();
  const [result, setResult] = useState('');
  return (
    <>
      <h1>Home of {session.status === 'authenticated' ? session.user.name : 'nobody'}</h1>
      <button
        onClick={() =>
          api.get('/api/events').then(
            () => setResult('loaded'),
            () => setResult('failed'),
          )
        }
      >
        Load events
      </button>
      <button onClick={logout}>Log out</button>
      <p>{result}</p>
    </>
  );
}

function renderRoutes(route = '/') {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginScreen />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<Home />} />
        <Route path="/bookings" element={<Home />} />
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<h1>Admin screen</h1>} />
        </Route>
      </Route>
    </Routes>,
    { route },
  );
}

const loginScreen = () => screen.findByRole('heading', { name: 'Login screen' });
const home = (name: string) => screen.findByRole('heading', { name: `Home of ${name}` });

describe('session', () => {
  it('sends a visitor without a token to /login, remembering the page', async () => {
    renderRoutes('/bookings?page=2');

    await loginScreen();
    expect(screen.getByText('from: /bookings?page=2')).toBeInTheDocument();
  });

  it('restores the session from the stored token on load', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'stored-token');
    let authorization: string | null = null;
    server.use(
      http.get(`${API}/api/auth/me`, ({ request }) => {
        authorization = request.headers.get('authorization');
        return HttpResponse.json({ user: USER });
      }),
    );

    renderRoutes();

    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    await home(USER.name);
    expect(authorization).toBe('Bearer stored-token');
  });

  it('drops a stored token the server rejects', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'expired');
    server.use(
      http.get(`${API}/api/auth/me`, () =>
        apiError(401, 'INVALID_TOKEN', 'Invalid or expired token'),
      ),
    );

    renderRoutes();

    await loginScreen();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('keeps the token and offers a retry when the server cannot be reached', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'stored-token');
    server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.error(), { once: true }));
    const { user } = renderRoutes();

    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe('stored-token');

    server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json({ user: USER })));
    await user.click(retry);

    await home(USER.name);
  });

  it('stores the token after logging in', async () => {
    server.use(
      http.post(`${API}/api/auth/login`, () =>
        HttpResponse.json({ token: 'new-token', user: USER }),
      ),
    );
    const { user } = renderRoutes('/login');

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(window.localStorage.getItem(TOKEN_KEY)).toBe('new-token'));
  });

  it('clears the session on logout without remembering the page', async () => {
    signedInAs(USER);
    const { user } = renderRoutes('/bookings');

    await home(USER.name);
    await user.click(screen.getByRole('button', { name: 'Log out' }));

    await loginScreen();
    expect(screen.getByText('from: nowhere')).toBeInTheDocument();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('sends the user to /login when any later call answers 401', async () => {
    signedInAs(USER);
    server.use(
      http.get(`${API}/api/events`, () =>
        apiError(401, 'INVALID_TOKEN', 'Invalid or expired token'),
      ),
    );
    const { user } = renderRoutes('/bookings');

    await home(USER.name);
    await user.click(screen.getByRole('button', { name: 'Load events' }));

    await loginScreen();
    expect(screen.getByText('from: /bookings')).toBeInTheDocument();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe('admin route', () => {
  it('lets an admin in', async () => {
    signedInAs(ADMIN);

    renderRoutes('/admin');

    expect(await screen.findByRole('heading', { name: 'Admin screen' })).toBeInTheDocument();
  });

  it('sends other users home', async () => {
    signedInAs(USER);

    renderRoutes('/admin');

    await home(USER.name);
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });
});
