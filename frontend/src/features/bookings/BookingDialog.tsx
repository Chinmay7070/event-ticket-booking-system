import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/toast-context';
import { formatDateTime } from '../../lib/date-format';
import { formatPaise } from '../../lib/money';
import { useAuth } from '../auth/auth-context';
import type { TicketEvent } from '../events/types';

/** The most the server accepts in one booking (docs/api.md). */
const MAX_PER_BOOKING = 10_000;

interface BookingDialogProps {
  event: TicketEvent;
  onClose: () => void;
}

const plural = (count: number) => (count === 1 ? 'ticket' : 'tickets');

export function BookingDialog({ event, onClose }: BookingDialogProps) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const id = useId();
  // Text, so the field can be emptied while typing a new number.
  const [text, setText] = useState('1');

  const max = Math.min(event.seatsAvailable, MAX_PER_BOOKING);
  const count = Number(text);
  const valid = Number.isInteger(count) && count >= 1 && count <= max;
  const step = (by: number) => setText(String(Math.max(1, Math.min(max, Math.floor(count) + by))));

  const booking = useMutation({
    mutationFn: (quantity: number) =>
      api.post(`/api/events/${event.id}/book`, { tickets: quantity }),
    onSuccess: (_booking, quantity) =>
      showToast(`Booked ${quantity} ${plural(quantity)} for ${event.name}`),
    // Success or failure, the seat counts on screen may be out of date now.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });

  function confirm(submit: FormEvent) {
    submit.preventDefault();
    if (valid && !booking.isPending) {
      booking.mutate(count, { onSuccess: onClose });
    }
  }

  const range = max < 1 ? 'No seats are left' : `Choose from 1 to ${max} ${plural(max)}`;

  return (
    <Modal labelledBy={`${id}-title`} onClose={onClose}>
      <h2 id={`${id}-title`} className="text-2xl font-extrabold wrap-anywhere">
        Book {event.name}
      </h2>
      <p className="text-muted mt-1">
        {formatDateTime(event.startsAt)} · {event.venue}
      </p>

      <form noValidate onSubmit={confirm} className="mt-5">
        <label htmlFor={`${id}-tickets`} className="field-label">
          Tickets
        </label>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="btn-secondary w-12 text-2xl"
            aria-label="Remove a ticket"
            disabled={!(count > 1)}
            onClick={() => step(-1)}
          >
            −
          </button>
          <input
            id={`${id}-tickets`}
            data-autofocus
            type="number"
            inputMode="numeric"
            min={1}
            max={max}
            value={text}
            onChange={(change) => setText(change.target.value)}
            aria-invalid={!valid}
            aria-describedby={`${id}-range`}
            className="field-input text-center text-xl font-bold"
          />
          <button
            type="button"
            className="btn-secondary w-12 text-2xl"
            aria-label="Add a ticket"
            disabled={!(count < max)}
            onClick={() => step(1)}
          >
            +
          </button>
        </div>
        <p id={`${id}-range`} className={valid ? 'text-muted mt-1 text-sm' : 'field-error'}>
          {range}
        </p>

        <p
          aria-live="polite"
          className="mt-5 flex items-baseline justify-between border-t-2 border-dashed border-stone-300 pt-4"
        >
          <span>Total at {formatPaise(event.ticketPricePaise)} each</span>
          <span data-testid="total" className="font-display text-3xl font-extrabold">
            {valid ? formatPaise(event.ticketPricePaise * count) : '—'}
          </span>
        </p>

        {booking.error && (
          <p role="alert" className="bg-coral/10 text-coral-dark mt-4 rounded-xl p-3 font-medium">
            {booking.error.message}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!valid || booking.isPending}>
            Confirm booking
          </button>
        </div>
      </form>
    </Modal>
  );
}
