import { describe, expect, it, vi } from 'vitest';
import { createBookingService } from '../../../src/modules/bookings/booking.service.js';
import {
  NOW,
  bookingRecord,
  createFakeBookingRepository,
  fixedClock,
} from '../../helpers/booking-fakes.js';

function setup() {
  const bookings = createFakeBookingRepository();
  return { bookings, service: createBookingService({ bookings, clock: fixedClock }) };
}

describe('book', () => {
  it('books at the time on the clock and returns a cancellable booking', async () => {
    const { bookings, service } = setup();

    const booking = await service.book('user-1', 'event-1', 2);

    expect(bookings.book).toHaveBeenCalledWith({
      userId: 'user-1',
      eventId: 'event-1',
      tickets: 2,
      now: NOW,
    });
    expect(booking).toEqual({ ...bookingRecord(), canCancel: true });
  });

  it.each([
    ['no such event', null, 404, 'EVENT_NOT_FOUND'],
    ['it starts now', { startsAt: NOW, seatsAvailable: 100 }, 409, 'EVENT_ALREADY_STARTED'],
    [
      'it has too few seats',
      { startsAt: new Date(NOW.getTime() + 1000), seatsAvailable: 1 },
      409,
      'NOT_ENOUGH_SEATS',
    ],
  ])('explains a refusal when %s', async (_label, event, statusCode, code) => {
    const { bookings, service } = setup();
    vi.mocked(bookings.book).mockResolvedValueOnce({ booking: null, event });

    await expect(service.book('user-1', 'event-1', 2)).rejects.toMatchObject({ statusCode, code });
  });

  it('says how many seats are left', async () => {
    const { bookings, service } = setup();
    vi.mocked(bookings.book).mockResolvedValueOnce({
      booking: null,
      event: { startsAt: new Date(NOW.getTime() + 1000), seatsAvailable: 3 },
    });

    await expect(service.book('user-1', 'event-1', 5)).rejects.toThrow(
      'Not enough seats: 3 available',
    );
  });
});

describe('listMine', () => {
  it("asks for one page of the caller's bookings and reports the totals", async () => {
    const { bookings, service } = setup();
    vi.mocked(bookings.listForUser).mockResolvedValueOnce({ bookings: [], total: 25 });

    const result = await service.listMine('user-1', { page: 2, pageSize: 10 });

    expect(bookings.listForUser).toHaveBeenCalledWith('user-1', { skip: 10, take: 10 });
    expect(result).toEqual({
      bookings: [],
      pagination: { page: 2, pageSize: 10, total: 25, totalPages: 3 },
    });
  });

  it('allows cancelling only a confirmed booking for an event that has not started', async () => {
    const { bookings, service } = setup();
    const later = new Date(NOW.getTime() + 1000);
    vi.mocked(bookings.listForUser).mockResolvedValueOnce({
      bookings: [
        bookingRecord({ id: 'upcoming' }, later),
        bookingRecord({ id: 'starting-now' }, NOW),
        bookingRecord({ id: 'cancelled', status: 'CANCELLED', cancelledAt: NOW }, later),
      ],
      total: 3,
    });

    const result = await service.listMine('user-1', { page: 1, pageSize: 20 });

    expect(result.bookings.map(({ id, canCancel }) => [id, canCancel])).toEqual([
      ['upcoming', true],
      ['starting-now', false],
      ['cancelled', false],
    ]);
  });
});

describe('cancel', () => {
  const later = new Date(NOW.getTime() + 1000);

  it("cancels as the caller, at the clock's time", async () => {
    const { bookings, service } = setup();

    const booking = await service.cancel('user-1', 'booking-1');

    expect(bookings.cancel).toHaveBeenCalledWith({
      bookingId: 'booking-1',
      userId: 'user-1',
      now: NOW,
    });
    expect(booking).toMatchObject({ status: 'CANCELLED', cancelledAt: NOW, canCancel: false });
  });

  it.each([
    ['the caller has no such booking', null, 404, 'BOOKING_NOT_FOUND'],
    [
      'the event starts now',
      { status: 'CONFIRMED' as const, startsAt: NOW },
      409,
      'EVENT_ALREADY_STARTED',
    ],
    [
      'it is already cancelled',
      { status: 'CANCELLED' as const, startsAt: later },
      409,
      'BOOKING_ALREADY_CANCELLED',
    ],
    [
      'it is already cancelled and the event has since started',
      { status: 'CANCELLED' as const, startsAt: NOW },
      409,
      'BOOKING_ALREADY_CANCELLED',
    ],
  ])('explains a refusal when %s', async (_label, existing, statusCode, code) => {
    const { bookings, service } = setup();
    vi.mocked(bookings.cancel).mockResolvedValueOnce({ booking: null, existing });

    await expect(service.cancel('user-1', 'booking-1')).rejects.toMatchObject({
      statusCode,
      code,
    });
  });
});
