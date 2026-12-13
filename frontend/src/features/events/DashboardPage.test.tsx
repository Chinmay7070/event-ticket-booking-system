import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';
import { anEvent } from '../../test/fixtures';
import { apiError, serveEvents } from '../../test/mocks';
import { renderWithProviders } from '../../test/render';
import { API, server } from '../../test/server';
import { DashboardPage } from './DashboardPage';

function BackButton() {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>Browser back</button>;
}

const renderDashboard = (route = '/') =>
  renderWithProviders(
    <Routes>
      <Route
        path="/"
        element={
          <>
            <BackButton />
            <DashboardPage />
          </>
        }
      />
    </Routes>,
    { route },
  );

const rock = anEvent();
const play = anEvent({ id: 'b', code: 'PLAY-1', name: 'The Play', category: 'THEATRE' });

const card = (name: string) => screen.findByRole('article', { name });
const location = () => screen.getByTestId('location');

describe('dashboard', () => {
  it('shows skeletons, then a card per upcoming event', async () => {
    const requests = serveEvents(() => ({ events: [rock, play] }));

    renderDashboard();

    expect(screen.getByRole('status', { name: 'Loading events' })).toBeInTheDocument();
    await card('Rock Night');
    await card('The Play');
    expect(screen.queryByRole('status', { name: 'Loading events' })).not.toBeInTheDocument();
    expect(requests.map((url) => url.pathname + url.search)).toEqual([
      '/api/events?page=1&pageSize=12',
    ]);
  });

  it('says when there are no upcoming events', async () => {
    serveEvents(() => ({ events: [] }));

    renderDashboard();

    expect(await screen.findByText('No upcoming events yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('shows the server message with a retry button when loading fails', async () => {
    server.use(
      http.get(
        `${API}/api/events`,
        () => apiError(500, 'INTERNAL_ERROR', 'Internal server error'),
        {
          once: true,
        },
      ),
    );
    const { user } = renderDashboard();

    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error');

    serveEvents(() => ({ events: [rock] }));
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await card('Rock Night');
  });

  it('explains which filter the server rejected', async () => {
    server.use(
      http.get(`${API}/api/events/search`, () =>
        apiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
          { path: 'from', message: 'from cannot be later than to' },
        ]),
      ),
    );

    renderDashboard('/?from=2099-02-01&to=2099-01-01');

    expect(await screen.findByRole('alert')).toHaveTextContent('from cannot be later than to');
  });

  it('pages forwards and back, keeping the page in the URL', async () => {
    const requests = serveEvents(() => ({ events: [rock], total: 30 }));
    const { user } = renderDashboard();

    await card('Rock Night');
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    expect(location()).toHaveTextContent('/?page=2');
    expect(requests.at(-1)?.searchParams.get('page')).toBe('2');

    await user.click(screen.getByRole('button', { name: 'Previous' }));

    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    expect(location()).toHaveTextContent(/^\/$/);
  });

  it('fills the filter bar from a shared link and searches with it', async () => {
    const requests = serveEvents(() => ({ events: [rock] }));

    renderDashboard('/?name=rock&venue=arena&category=CONCERT&from=2099-03-01&minPrice=500');

    await card('Rock Night');
    expect(screen.getByLabelText('Name')).toHaveValue('rock');
    expect(screen.getByLabelText('Venue')).toHaveValue('arena');
    expect(screen.getByLabelText('Category')).toHaveValue('CONCERT');
    expect(screen.getByLabelText('From')).toHaveValue('2099-03-01');
    expect(screen.getByLabelText('Min price (₹)')).toHaveValue(500);
    expect(requests[0]?.pathname).toBe('/api/events/search');
    expect(requests[0]?.searchParams.get('minPricePaise')).toBe('50000');
  });

  it('waits for typing to pause before searching by name', async () => {
    const requests = serveEvents(() => ({ events: [rock] }));
    const { user } = renderDashboard('/?page=2');
    await card('Rock Night');

    await user.type(screen.getByLabelText('Name'), 'rock');

    await waitFor(() => expect(location()).toHaveTextContent('/?name=rock'));
    await waitFor(() => expect(requests).toHaveLength(2));
    // One search for the whole word, back on the first page.
    expect(requests[1]?.pathname).toBe('/api/events/search');
    expect(requests[1]?.searchParams.get('name')).toBe('rock');
    expect(requests[1]?.searchParams.get('page')).toBe('1');
  });

  it('searches as soon as a category is chosen', async () => {
    const requests = serveEvents(() => ({ events: [play] }));
    const { user } = renderDashboard();
    await card('The Play');

    await user.selectOptions(screen.getByLabelText('Category'), 'THEATRE');

    expect(location()).toHaveTextContent('/?category=THEATRE');
    await waitFor(() => expect(requests.at(-1)?.searchParams.get('category')).toBe('THEATRE'));
  });

  it('restores the earlier filters on browser back', async () => {
    serveEvents(() => ({ events: [rock] }));
    const { user } = renderDashboard();
    await card('Rock Night');
    await user.selectOptions(screen.getByLabelText('Category'), 'THEATRE');
    await user.type(screen.getByLabelText('Venue'), 'arena');
    await waitFor(() => expect(location()).toHaveTextContent('venue=arena'));

    await user.click(screen.getByRole('button', { name: 'Browser back' }));

    await waitFor(() => expect(screen.getByLabelText('Venue')).toHaveValue(''));
    expect(screen.getByLabelText('Category')).toHaveValue('THEATRE');
    expect(location()).toHaveTextContent('/?category=THEATRE');
  });

  it('clears every filter at once', async () => {
    const requests = serveEvents((url) => ({
      events: url.pathname.endsWith('search') ? [] : [rock],
    }));
    const { user } = renderDashboard('/?name=nothing&category=SPORTS');

    expect(await screen.findByText('No events match your filters')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    await card('Rock Night');
    expect(location()).toHaveTextContent(/^\/$/);
    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.getByLabelText('Category')).toHaveValue('');
    expect(requests.at(-1)?.pathname).toBe('/api/events');
  });

  it('does not search after filters are cleared while typing', async () => {
    const requests = serveEvents(() => ({ events: [rock] }));
    const { user } = renderDashboard('/?category=CONCERT');
    await card('Rock Night');

    await user.type(screen.getByLabelText('Name'), 'x');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    // Longer than the typing delay.
    await new Promise((resolve) => setTimeout(resolve, 500));

    expect(location()).toHaveTextContent(/^\/$/);
    expect(requests.some((url) => url.searchParams.has('name'))).toBe(false);
  });
});
