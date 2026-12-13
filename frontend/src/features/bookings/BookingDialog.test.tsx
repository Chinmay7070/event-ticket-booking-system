import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { anEvent } from '../../test/fixtures';
import { apiError, serveEvents } from '../../test/mocks';
import { QueryProbe } from '../../test/QueryProbe';
import { renderWithProviders } from '../../test/render';
import { API, server } from '../../test/server';
import { DashboardPage } from '../events/DashboardPage';
import type { TicketEvent } from '../events/types';

/** The dashboard with one event the test can change, and the booking endpoint. */
async function openDialog(
  overrides: Partial<TicketEvent> = {},
  respond: () => Response | Promise<Response> = () => HttpResponse.json({}, { status: 201 }),
) {
  const held = { event: anEvent(overrides) };
  const lists = serveEvents(() => ({ events: [held.event] }));
  const bookings: unknown[] = [];
  server.use(
    http.post(`${API}/api/events/${held.event.id}/book`, async ({ request }) => {
      bookings.push(await request.json());
      return respond();
    }),
  );
  const view = renderWithProviders(<DashboardPage />);
  const opener = await screen.findByRole('button', { name: 'Book Rock Night' });
  await view.user.click(opener);
  const dialog = screen.getByRole('dialog', { name: 'Book Rock Night' });
  return { ...view, held, lists, bookings, opener, dialog };
}

const inDialog = () => within(screen.getByRole('dialog'));
const tickets = () => inDialog().getByLabelText('Tickets');
const add = () => inDialog().getByRole('button', { name: 'Add a ticket' });
const remove = () => inDialog().getByRole('button', { name: 'Remove a ticket' });
const confirm = () => inDialog().getByRole('button', { name: 'Confirm booking' });
const total = () => inDialog().getByTestId('total');

describe('booking dialog', () => {
  it('opens on one ticket with the ticket field focused', async () => {
    const { dialog } = await openDialog();

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(tickets()).toHaveValue(1);
    expect(tickets()).toHaveFocus();
    expect(total()).toHaveTextContent('₹1,500');
  });

  it('steps between one and the seats available, updating the total', async () => {
    const { user } = await openDialog({ seatsAvailable: 3 });

    expect(remove()).toBeDisabled();
    await user.click(add());
    expect(total()).toHaveTextContent('₹3,000');
    await user.click(add());

    expect(tickets()).toHaveValue(3);
    expect(total()).toHaveTextContent('₹4,500');
    expect(add()).toBeDisabled();

    await user.click(remove());
    expect(tickets()).toHaveValue(2);
  });

  it.each(['', '0', '4', '1.5'])('does not allow booking %j tickets', async (typed) => {
    const { user } = await openDialog({ seatsAvailable: 3 });

    await user.clear(tickets());
    if (typed) {
      await user.type(tickets(), typed);
    }

    expect(confirm()).toBeDisabled();
    expect(tickets()).toBeInvalid();
    expect(tickets()).toHaveAccessibleDescription('Choose from 1 to 3 tickets');
  });

  it('never offers more than the 10,000 the server accepts', async () => {
    await openDialog({ seatsAvailable: 50_000 });

    expect(tickets()).toHaveAttribute('max', '10000');
  });

  it('keeps the keyboard focus inside the dialog', async () => {
    const { user, dialog } = await openDialog({ seatsAvailable: 3 });

    // Backwards from the first control wraps to the last, and forwards again.
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    for (let step = 0; step < 8; step += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('closes on Escape and returns focus to the Book button', async () => {
    const { user, opener, bookings } = await openDialog();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(bookings).toHaveLength(0);
  });

  it('closes with its Cancel button', async () => {
    const { user } = await openDialog();

    await user.click(inDialog().getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('books, confirms with a toast and refreshes the seat count', async () => {
    const context = await openDialog({ seatsAvailable: 200 }, () => {
      context.held.event = { ...context.held.event, seatsAvailable: 198 };
      return HttpResponse.json({}, { status: 201 });
    });
    const { user, bookings } = context;

    await user.click(add());
    await user.click(confirm());

    expect(await screen.findByText('Booked 2 tickets for Rock Night')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bookings).toEqual([{ tickets: 2 }]);
    expect(await screen.findByText('198 seats left')).toBeInTheDocument();
  });

  it('uses the singular for one ticket', async () => {
    const { user } = await openDialog();

    await user.click(confirm());

    expect(await screen.findByText('Booked 1 ticket for Rock Night')).toBeInTheDocument();
  });

  it('shows why a booking failed and offers the seats that are left', async () => {
    const context = await openDialog({ seatsAvailable: 5 }, () => {
      context.held.event = { ...context.held.event, seatsAvailable: 1 };
      return apiError(409, 'NOT_ENOUGH_SEATS', 'Not enough seats: 1 available');
    });
    const { user } = context;

    await user.click(add());
    await user.click(confirm());

    expect(await inDialog().findByRole('alert')).toHaveTextContent('Not enough seats: 1 available');
    // The list is read again, so the stepper now stops at one.
    await waitFor(() => expect(tickets()).toHaveAttribute('max', '1'));
    expect(tickets()).toHaveValue(2);
    expect(confirm()).toBeDisabled();
  });

  it('keeps the dialog and its message when the event has started', async () => {
    const context = await openDialog({}, () => {
      // A started event drops out of the upcoming list.
      serveEvents(() => ({ events: [] }));
      return apiError(409, 'EVENT_ALREADY_STARTED', 'This event has already started');
    });
    const { user } = context;

    await user.click(confirm());

    expect(await inDialog().findByRole('alert')).toHaveTextContent(
      'This event has already started',
    );
    expect(await screen.findByText('No upcoming events yet')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Book Rock Night' })).toBeInTheDocument();
  });

  it('sends one request however often confirm is pressed', async () => {
    const { user, bookings } = await openDialog({}, async () => {
      await delay(50);
      return HttpResponse.json({}, { status: 201 });
    });

    const button = confirm();
    await user.click(button);
    await user.click(button);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bookings).toHaveLength(1);
  });

  it('refreshes the bookings list as well as the events', async () => {
    serveEvents(() => ({ events: [anEvent()] }));
    server.use(
      http.post(`${API}/api/events/${anEvent().id}/book`, () =>
        HttpResponse.json({}, { status: 201 }),
      ),
    );
    const onFetch = vi.fn();
    const { user } = renderWithProviders(
      <>
        <QueryProbe name="bookings" onFetch={onFetch} />
        <DashboardPage />
      </>,
    );
    await user.click(await screen.findByRole('button', { name: 'Book Rock Night' }));
    expect(onFetch).toHaveBeenCalledTimes(1);

    await user.click(confirm());

    await waitFor(() => expect(onFetch).toHaveBeenCalledTimes(2));
  });
});
