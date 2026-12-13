import { formatDateTime } from '../../lib/date-format';
import { formatPaise } from '../../lib/money';
import { CATEGORY_STYLES } from '../events/category';
import type { TicketEvent } from '../events/types';

export type EventAction = 'edit' | 'seats' | 'delete';

interface EventTableProps {
  events: TicketEvent[];
  onAction: (action: EventAction, event: TicketEvent) => void;
}

const COLUMNS = ['Event', 'Category', 'When', 'Venue', 'Price', 'Seats left', 'Actions'];

/**
 * A table that turns into one card per row on narrow screens (see index.css).
 * The roles are spelled out because changing the CSS display of table elements
 * makes some browsers forget that they are a table.
 */
export function EventTable({ events, onAction }: EventTableProps) {
  return (
    <table role="table" className="admin-table">
      <thead role="rowgroup">
        <tr role="row">
          {COLUMNS.map((column) => (
            <th role="columnheader" scope="col" key={column}>
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {events.map((event) => (
          <tr role="row" key={event.id}>
            <td role="cell" data-label="Event">
              <span className="min-w-0 wrap-anywhere">
                <span className="block font-bold">{event.name}</span>
                <span className="text-muted block font-mono text-xs">{event.code}</span>
              </span>
            </td>
            <td role="cell" data-label="Category">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${CATEGORY_STYLES[event.category].badge}`}
              >
                {CATEGORY_STYLES[event.category].label}
              </span>
            </td>
            <td role="cell" data-label="When">
              {formatDateTime(event.startsAt)}
            </td>
            <td role="cell" data-label="Venue" className="wrap-anywhere">
              {event.venue}
            </td>
            <td role="cell" data-label="Price">
              {formatPaise(event.ticketPricePaise)}
            </td>
            <td role="cell" data-label="Seats left">
              {event.seatsAvailable}
            </td>
            <td role="cell" data-label="Actions">
              <span className="flex flex-wrap justify-end gap-x-3 gap-y-1 whitespace-nowrap lg:flex-nowrap">
                <button
                  type="button"
                  className="row-action"
                  aria-label={`Edit ${event.name}`}
                  onClick={() => onAction('edit', event)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="row-action"
                  aria-label={`Add seats to ${event.name}`}
                  onClick={() => onAction('seats', event)}
                >
                  Add seats
                </button>
                <button
                  type="button"
                  className="row-action text-coral-dark"
                  aria-label={`Delete ${event.name}`}
                  onClick={() => onAction('delete', event)}
                >
                  Delete
                </button>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
