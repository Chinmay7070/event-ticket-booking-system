import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/toast-context';
import { plural } from '../../lib/plural';
import { useRefreshData } from '../../lib/use-refresh-data';
import { useAuth } from '../auth/auth-context';
import type { TicketEvent } from '../events/types';

/** The most the server accepts at a time (docs/api.md). */
const MAX_PER_ADDITION = 10_000;

export function AddSeatsDialog({ event, onClose }: { event: TicketEvent; onClose: () => void }) {
  const { api } = useAuth();
  const showToast = useToast();
  const refresh = useRefreshData();
  const id = useId();
  const [text, setText] = useState('');
  const seats = Number(text);
  const valid = /^\d+$/.test(text) && seats >= 1 && seats <= MAX_PER_ADDITION;

  const addition = useMutation({
    mutationFn: (count: number) => api.post(`/api/events/${event.id}/add-seats`, { seats: count }),
    onSuccess: (_event, count) => showToast(`Added ${plural(count, 'seat')} to ${event.name}`),
    onSettled: refresh,
  });

  function confirm(submit: FormEvent) {
    submit.preventDefault();
    if (valid && !addition.isPending) {
      addition.mutate(seats, { onSuccess: onClose });
    }
  }

  return (
    <Modal labelledBy={`${id}-title`} onClose={onClose}>
      <h2 id={`${id}-title`} className="text-2xl font-extrabold">
        Add seats
      </h2>
      <p className="text-muted mt-1 wrap-anywhere">
        {event.name} has {plural(event.seatsAvailable, 'seat')} left now.
      </p>
      <form noValidate onSubmit={confirm} className="mt-4">
        <label htmlFor={`${id}-seats`} className="field-label">
          Seats to add
        </label>
        <input
          id={`${id}-seats`}
          data-autofocus
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_PER_ADDITION}
          value={text}
          onChange={(change) => setText(change.target.value)}
          aria-invalid={text !== '' && !valid}
          aria-describedby={`${id}-range`}
          className="field-input"
        />
        <p id={`${id}-range`} className="text-muted mt-1 text-sm">
          A whole number from 1 to 10,000.
        </p>
        {addition.error && (
          <p role="alert" className="bg-coral/10 text-coral-dark mt-4 rounded-xl p-3 font-medium">
            {addition.error.message}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!valid || addition.isPending}>
            Add seats
          </button>
        </div>
      </form>
    </Modal>
  );
}
