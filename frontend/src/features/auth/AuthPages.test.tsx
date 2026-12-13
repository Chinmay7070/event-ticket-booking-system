import { screen, waitFor } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { TOKEN_KEY, USER } from '../../test/fixtures';
import { apiError, signedInAs } from '../../test/mocks';
import { renderWithProviders } from '../../test/render';
import { API, server } from '../../test/server';
import { ProtectedRoute } from './guards';
import { LoginPage } from './LoginPage';
import { RegisterPage } from './RegisterPage';

function renderAuth(route: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<h1>Dashboard</h1>} />
        <Route path="/bookings" element={<h1>Bookings</h1>} />
      </Route>
    </Routes>,
    { route },
  );
}

type User = ReturnType<typeof userEvent.setup>;

/** Records the bodies posted to an auth endpoint and answers with `respond`. */
function onPost(path: string, respond: () => Response) {
  const bodies: unknown[] = [];
  server.use(
    http.post(`${API}${path}`, async ({ request }) => {
      bodies.push(await request.json());
      return respond();
    }),
  );
  return bodies;
}

const signedIn = () => HttpResponse.json({ token: 'new-token', user: USER });

const field = (label: string) => screen.getByLabelText(label);

async function fillLogin(user: User, email = 'asha@example.com', password = 'secret-password') {
  await user.type(field('Email'), email);
  await user.type(field('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

async function fillRegister(
  user: User,
  { name = 'Asha Rao', email = 'asha@example.com', password = 'secret-password' } = {},
) {
  await user.type(field('Name'), name);
  await user.type(field('Email'), email);
  await user.type(field('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Create account' }));
}

describe('login page', () => {
  it('asks for both fields without calling the API', async () => {
    const bodies = onPost('/api/auth/login', signedIn);
    const { user } = renderAuth('/login');

    await user.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => expect(field('Email')).toBeInvalid());
    expect(field('Email')).toHaveAccessibleDescription('Enter a valid email address');
    expect(field('Password')).toHaveAccessibleDescription('Password is required');
    expect(bodies).toHaveLength(0);
  });

  it('logs in and returns to the page the user came from', async () => {
    onPost('/api/auth/login', signedIn);
    const { user } = renderAuth('/bookings?page=2');

    await fillLogin(user);

    expect(await screen.findByRole('heading', { name: 'Bookings' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/bookings?page=2');
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe('new-token');
  });

  it('goes to the dashboard when opened directly', async () => {
    const bodies = onPost('/api/auth/login', signedIn);
    const { user } = renderAuth('/login');

    await fillLogin(user, '  Asha@Example.com ');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(bodies).toEqual([{ email: 'asha@example.com', password: 'secret-password' }]);
  });

  it('shows wrong credentials as a form error', async () => {
    onPost('/api/auth/login', () =>
      apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
    );
    const { user } = renderAuth('/login');

    await fillLogin(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(field('Email')).toBeValid();
  });

  it('keeps the return page when switching to register', async () => {
    onPost('/api/auth/register', signedIn);
    const { user } = renderAuth('/bookings');

    await user.click(screen.getByRole('link', { name: 'Create an account' }));
    await fillRegister(user);

    expect(await screen.findByRole('heading', { name: 'Bookings' })).toBeInTheDocument();
  });

  it('redirects a user who is already signed in', async () => {
    signedInAs(USER);

    renderAuth('/login');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });
});

describe('register page', () => {
  it('checks each field the way the server does', async () => {
    const bodies = onPost('/api/auth/register', signedIn);
    const { user } = renderAuth('/register');

    await fillRegister(user, { name: ' A ', email: 'asha@', password: 'short' });

    await waitFor(() => expect(field('Name')).toBeInvalid());
    expect(field('Name')).toHaveAccessibleDescription('Name must be at least 2 characters');
    expect(field('Email')).toHaveAccessibleDescription('Enter a valid email address');
    expect(field('Password')).toHaveAccessibleDescription('Password must be at least 8 characters');
    expect(bodies).toHaveLength(0);
  });

  it('limits the password to 72 bytes, not 72 characters', async () => {
    const { user } = renderAuth('/register');

    // 25 rupee signs are 75 bytes in UTF-8.
    await fillRegister(user, { password: '₹'.repeat(25) });

    await waitFor(() =>
      expect(field('Password')).toHaveAccessibleDescription('Password is too long'),
    );
  });

  it('registers and goes to the dashboard', async () => {
    const bodies = onPost('/api/auth/register', signedIn);
    const { user } = renderAuth('/register');

    await fillRegister(user, { name: '  Asha Rao ' });

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(bodies).toEqual([
      { name: 'Asha Rao', email: 'asha@example.com', password: 'secret-password' },
    ]);
  });

  it('puts a taken email on the email field', async () => {
    onPost('/api/auth/register', () =>
      apiError(409, 'EMAIL_TAKEN', 'An account with this email already exists'),
    );
    const { user } = renderAuth('/register');

    await fillRegister(user);

    await waitFor(() => expect(field('Email')).toBeInvalid());
    expect(field('Email')).toHaveAccessibleDescription('An account with this email already exists');
  });

  it('puts server validation details on their fields', async () => {
    onPost('/api/auth/register', () =>
      apiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
        { path: 'name', message: 'Name contains an invalid character' },
      ]),
    );
    const { user } = renderAuth('/register');

    await fillRegister(user);

    await waitFor(() =>
      expect(field('Name')).toHaveAccessibleDescription('Name contains an invalid character'),
    );
  });

  it('shows other failures above the form', async () => {
    onPost('/api/auth/register', () =>
      apiError(429, 'RATE_LIMITED', 'Too many requests, please try again later'),
    );
    const { user } = renderAuth('/register');

    await fillRegister(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests');
  });
});
