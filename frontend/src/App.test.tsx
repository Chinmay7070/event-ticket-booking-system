import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { ADMIN, USER } from './test/fixtures';
import { serveBookings, serveEvents, signedInAs } from './test/mocks';
import { renderWithProviders } from './test/render';

function renderApp(route: string, user?: object) {
  if (user) {
    signedInAs(user);
  }
  serveEvents(() => ({ events: [] }));
  serveBookings(() => ({ bookings: [] }));
  return renderWithProviders(<App />, { route });
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const nav = () => screen.getByRole('navigation', { name: 'Main' });
const link = (name: string) => within(nav()).queryByRole('link', { name });

describe('app shell', () => {
  it('shows the header with the signed-in user on the dashboard', async () => {
    renderApp('/', USER);

    await heading('Upcoming events');
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Marquee' })).toBeInTheDocument();
    expect(header).toHaveTextContent(USER.name);
    expect(link('Events')).toHaveAttribute('aria-current', 'page');
    expect(link('My Bookings')).toBeInTheDocument();
    expect(link('Admin')).not.toBeInTheDocument();
  });

  it('moves between pages from the header', async () => {
    const { user } = renderApp('/', USER);
    await heading('Upcoming events');

    await user.click(link('My Bookings')!);

    await heading('My Bookings');
    expect(link('My Bookings')).toHaveAttribute('aria-current', 'page');
  });

  it('offers the admin page to admins only', async () => {
    const { user } = renderApp('/', ADMIN);
    await heading('Upcoming events');

    await user.click(link('Admin')!);

    await heading('Admin');
  });

  it('logs out to the login page', async () => {
    const { user } = renderApp('/bookings', USER);
    await heading('My Bookings');

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    await heading('Log in');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });

  it('offers registration to visitors', async () => {
    renderApp('/register');

    await heading('Create your account');
  });

  it('has a page for unknown addresses', async () => {
    renderApp('/no-such-page', USER);

    await heading('Page not found');
  });
});
