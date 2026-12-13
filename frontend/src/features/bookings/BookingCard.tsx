import { useId } from 'react';
import { formatDateTime } from '../../lib/date-format';
import { formatPaise } from '../../lib/money';
import { plural } from '../../lib/plural';
import { CATEGORY_STYLES } from '../events/category';
import type { Booking } from './types';

/** A booking as a ticket stub. A cancelled one is greyed out. */
export function BookingCard({ booking, onCancel }: { booking: Booking; onCancel: () => void }) {
  const titleId = useId();
  const { event } = booking;
  const category = CATEGORY_STYLES[event.category];
  const cancelled = booking.status === 'CANCELLED';

  return (
    <article aria-labelledby={titleId} className={`ticket ${cancelled ? 'ticket-muted' : ''}`}>
      <div className="ticket-body">
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-2 ${cancelled ? 'bg-stone-400' : category.stripe}`}
        />
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span
            className={`rounded-full px-3 py-1 ${
              cancelled ? 'bg-stone-300 text-ink' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {cancelled ? 'Cancelled' : 'Confirmed'}
          </span>
          <span className={`rounded-full px-3 py-1 ${category.badge} ${cancelled && 'grayscale'}`}>
            {category.label}
          </span>
          <span className="text-muted ml-auto font-mono tracking-wider">{event.code}</span>
        </div>
        <h2
          id={titleId}
          className={`mt-3 text-2xl font-extrabold wrap-anywhere ${cancelled ? 'text-muted' : ''}`}
        >
          {event.name}
        </h2>
        <p className="mt-1 font-medium wrap-anywhere">{event.venue}</p>
        <p className="text-muted mt-1">
          <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
        </p>
        <p className="text-muted mt-3 text-sm">
          Booked on <time dateTime={booking.bookedAt}>{formatDateTime(booking.bookedAt)}</time>
        </p>
      </div>

      <div className="ticket-stub">
        <div>
          <p className="text-muted text-sm">
            {plural(booking.tickets, 'ticket')} at {formatPaise(booking.unitPricePaise)} each
          </p>
          <p className={`font-display text-2xl font-extrabold ${cancelled ? 'line-through' : ''}`}>
            {formatPaise(booking.totalPricePaise)}
          </p>
        </div>
        {booking.canCancel && (
          <button
            type="button"
            className="btn-secondary"
            aria-label={`Cancel booking for ${event.name}`}
            onClick={onCancel}
          >
            Cancel
          </button>
        )}
      </div>
    </article>
  );
}
