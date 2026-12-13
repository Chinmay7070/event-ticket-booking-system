import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { aBooking } from '../../test/fixtures';
import { apiError, serveBookings } from '../../test/mocks';
import { QueryProbe } from '../../test/QueryProbe';
import { renderWithProviders } from '../../test/render';
import { API, server } from '../../test/server';
import { BookingsPage } from './BookingsPage';
import type { Booking } from './types';

const confirmed = aBooking();
const cancelled = aBooking({
  id: 'b2',
  status: 'CANCELLED',
  cancelledAt: '2026-12-13T10:00:00.000Z',
  canCancel: false,
  event: { ...confirmed.event, name: 'Old Show', code: 'OLD-1' },
});

const renderPage = (route = '/bookings') => renderWithProviders(<BookingsPage />, { route });
const card = (name: string) => screen.findByRole('article', { name });
const cancelButton = () => screen.getByRole('button', { name: 'Cancel booking for Rock Night' });
const dialog = () => screen.getByRole('dialog', { name: 'Cancel booking' });

/** One booking, plus the cancel endpoint answering with `respond`. */
function oneBooking(respond: () => Response, booking: Booking = confirmed) {
  const held = { booking };
  serveBookings(() => ({ bookings: [held.booking] }));
  const cancels: string[] = [];
  server.use(
    http.post(`${API}/api/bookings/${booking.id}/cancel`, () => {
      cancels.push(booking.id);
      held.booking = { ...held.booking, status: 'CANCELLED', canCancel: false };
      return respond();
    }),
  );
  return cancels;
}

describe('my bookings', () => {
  it('shows each booking, with Cancel only where it is still allowed', async () => {
    serveBookings(() => ({ bookings: [confirmed, cancelled] }));

    renderPage();

    const booking = await card('Rock Night');
    for (const text of ['ROCK-2027', 'City Arena', '2 tickets', '₹1,500 each', '₹3,000']) {
      expect(booking).toHaveTextContent(text);
    }
    expect(booking).toHaveTextContent('Confirmed');
    expect(booking).toHaveTextContent(/1 Mar.*2099.*7:30\s?pm IST/i);
    expect(booking).toHaveTextContent(/Booked on.*13 Dec.*2026.*2:30\s?pm/i);
    expect(within(booking).getByRole('button')).toBe(cancelButton());

    const old = await card('Old Show');
    expect(old).toHaveTextContent('Cancelled');
    expect(within(old).queryByRole('button')).not.toBeInTheDocument();
  });

  it('pages through the bookings', async () => {
    const requests = serveBookings(() => ({ bookings: [confirmed], total: 25 }));
    const { user } = renderPage();
    await card('Rock Night');

    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/bookings?page=2');
    expect(requests.at(-1)?.searchParams.get('page')).toBe('2');
  });

  it('points to the events page when there are no bookings', async () => {
    serveBookings(() => ({ bookings: [] }));

    renderPage();

    expect(screen.getByRole('status', { name: 'Loading your bookings' })).toBeInTheDocument();
    expect(await screen.findByText('You have no bookings yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/');
  });

  it('offers a retry when loading fails', async () => {
    server.use(
      http.get(
        `${API}/api/bookings/me`,
        () => apiError(500, 'INTERNAL_ERROR', 'Internal server error'),
        { once: true },
      ),
    );
    const { user } = renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error');

    serveBookings(() => ({ bookings: [confirmed] }));
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await card('Rock Night');
  });

  it('asks before cancelling', async () => {
    const cancels = oneBooking(() => HttpResponse.json({}));
    const { user } = renderPage();
    await card('Rock Night');

    await user.click(cancelButton());

    expect(dialog()).toHaveTextContent(
      'Cancel 2 tickets for Rock Night? The seats will be released.',
    );
    await user.click(within(dialog()).getByRole('button', { name: 'Keep booking' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(cancels).toHaveLength(0);
  });

  it('cancels, confirms with a toast and refreshes bookings and events', async () => {
    const cancels = oneBooking(() => HttpResponse.json({}), aBooking({ tickets: 1 }));
    const onEventsFetch = vi.fn();
    const { user } = renderWithProviders(
      <>
        <QueryProbe name="events" onFetch={onEventsFetch} />
        <BookingsPage />
      </>,
      { route: '/bookings' },
    );
    await card('Rock Night');

    await user.click(cancelButton());
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel ticket' }));

    expect(await screen.findByText('Cancelled 1 ticket for Rock Night')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(cancels).toHaveLength(1);
    await waitFor(async () => expect(await card('Rock Night')).toHaveTextContent('Cancelled'));
    await waitFor(() => expect(onEventsFetch).toHaveBeenCalledTimes(2));
  });

  it.each([
    ['BOOKING_ALREADY_CANCELLED', 'This booking is already cancelled'],
    ['EVENT_ALREADY_STARTED', 'This event has already started'],
  ])('shows %s in the dialog', async (code, message) => {
    oneBooking(() => apiError(409, code, message));
    const { user } = renderPage();
    await card('Rock Night');

    await user.click(cancelButton());
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel tickets' }));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(message);
  });
});
