import { useId } from 'react';
import { isBookable } from '../../lib/bookable';
import { formatDateTime } from '../../lib/date-format';
import { formatPaise } from '../../lib/money';
import { CATEGORY_STYLES } from './category';
import type { TicketEvent } from './types';

const FEW_SEATS_LEFT = 20;

interface EventCardProps {
  event: TicketEvent;
  now: Date;
  onBook: (event: TicketEvent) => void;
}

function availabilityBadge(seats: number) {
  if (seats === 0) {
    return { text: 'Sold out', style: 'bg-ink text-paper' };
  }
  return seats <= FEW_SEATS_LEFT ? { text: 'Few left', style: 'bg-coral text-white' } : null;
}

/** An event drawn as a ticket: details on top, price and Book button on the stub. */
export function EventCard({ event, now, onBook }: EventCardProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const reasonId = `${id}-reason`;
  const category = CATEGORY_STYLES[event.category];
  const badge = availabilityBadge(event.seatsAvailable);
  const state = isBookable(event, now);

  return (
    <article aria-labelledby={titleId} className="ticket">
      <div className="ticket-body">
        <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-2 ${category.stripe}`} />
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className={`rounded-full px-3 py-1 ${category.badge}`}>{category.label}</span>
          {badge && <span className={`rounded-full px-3 py-1 ${badge.style}`}>{badge.text}</span>}
          <span className="text-muted ml-auto font-mono tracking-wider">{event.code}</span>
        </div>
        <h2 id={titleId} className="mt-3 text-2xl font-extrabold wrap-anywhere">
          {event.name}
        </h2>
        <p className="mt-1 font-medium wrap-anywhere">{event.venue}</p>
        <p className="text-muted mt-1">
          <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
        </p>
      </div>

      <div className="ticket-stub">
        <div>
          <p className="font-display text-2xl font-extrabold">
            {formatPaise(event.ticketPricePaise)}
          </p>
          <p className="text-muted text-sm">
            {event.seatsAvailable} {event.seatsAvailable === 1 ? 'seat' : 'seats'} left
          </p>
        </div>
        <button
          type="button"
          className="btn-primary"
          disabled={!state.bookable}
          aria-describedby={state.bookable ? undefined : reasonId}
          // Screen reader users hear which event each button belongs to.
          aria-label={`Book ${event.name}`}
          onClick={() => onBook(event)}
        >
          Book
        </button>
        {!state.bookable && (
          <p id={reasonId} className="text-coral-dark w-full text-sm font-bold">
            {state.reason}
          </p>
        )}
      </div>
    </article>
  );
}
