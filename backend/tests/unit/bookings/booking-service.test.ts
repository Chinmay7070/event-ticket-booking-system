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
