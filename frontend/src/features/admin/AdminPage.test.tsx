import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { anEvent } from '../../test/fixtures';
import { apiError, serveEvents } from '../../test/mocks';
import { renderWithProviders } from '../../test/render';
import { API, server } from '../../test/server';
import type { TicketEvent } from '../events/types';
import { AdminPage } from './AdminPage';

const rock = anEvent();
const renderPage = () => renderWithProviders(<AdminPage />, { route: '/admin' });
const row = () => screen.findByRole('row', { name: /Rock Night/ });
const dialog = () => screen.getByRole('dialog');
const press = (name: string) => screen.getByRole('button', { name });

/** A list the test can change, as the real API's would. */
function oneEvent() {
  const held: { events: TicketEvent[] } = { events: [rock] };
  serveEvents(() => ({ events: held.events }));
  return held;
}

describe('admin events', () => {
  it('lists upcoming events a page at a time', async () => {
    const requests = serveEvents(() => ({ events: [rock], total: 45 }));
    const { user } = renderPage();

    const cells = await row();
    for (const text of ['ROCK-2027', 'Concert', 'City Arena', '2099', 'IST', '₹1,500', '200']) {
      expect(cells).toHaveTextContent(text);
    }
    await user.click(press('Next'));

    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    expect(requests.at(-1)?.search).toBe('?page=2&pageSize=20');
  });

  it('adds seats from a dialog and shows the new count', async () => {
    const held = oneEvent();
    let body: unknown;
    server.use(
      http.post(`${API}/api/events/${rock.id}/add-seats`, async ({ request }) => {
        body = await request.json();
        held.events = [{ ...rock, seatsAvailable: 250 }];
        return HttpResponse.json(held.events[0]!);
      }),
    );
    const { user } = renderPage();
    await row();

    await user.click(press('Add seats to Rock Night'));
    const input = within(dialog()).getByLabelText('Seats to add');
    const submit = within(dialog()).getByRole('button', { name: 'Add seats' });
    for (const bad of ['0', '10001', '2.5']) {
      await user.clear(input);
      await user.type(input, bad);
      expect(submit).toBeDisabled();
    }
    await user.clear(input);
    await user.type(input, '50');
    await user.click(submit);

    expect(await screen.findByText('Added 50 seats to Rock Night')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(body).toEqual({ seats: 50 });
    await waitFor(async () => expect(await row()).toHaveTextContent('250'));
  });

  it('deletes after a confirmation', async () => {
    const held = oneEvent();
    server.use(
      http.delete(`${API}/api/events/${rock.id}`, () => {
        held.events = [];
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderPage();
    await row();

    await user.click(press('Delete Rock Night'));
    expect(dialog()).toHaveTextContent('Delete Rock Night? This cannot be undone.');
    await user.click(within(dialog()).getByRole('button', { name: 'Delete event' }));

    expect(await screen.findByText('Deleted Rock Night')).toBeInTheDocument();
    expect(await screen.findByText('No upcoming events')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says clearly why an event with bookings stays', async () => {
    oneEvent();
    server.use(
      http.delete(`${API}/api/events/${rock.id}`, () =>
        apiError(409, 'EVENT_HAS_BOOKINGS', 'This event has bookings, so it cannot be deleted'),
      ),
    );
    const { user } = renderPage();
    await row();

    await user.click(press('Delete Rock Night'));
    await user.click(within(dialog()).getByRole('button', { name: 'Delete event' }));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      "This event has bookings and can't be deleted",
    );
  });
});
