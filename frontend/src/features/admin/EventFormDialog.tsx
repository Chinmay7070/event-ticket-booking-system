import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Modal } from '../../components/Modal';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/toast-context';
import { showServerError } from '../../lib/server-errors';
import { useRefreshData } from '../../lib/use-refresh-data';
import { useAuth } from '../auth/auth-context';
import { CATEGORY_STYLES } from '../events/category';
import { CATEGORIES } from '../events/types';
import type { TicketEvent } from '../events/types';
import { EVENT_FIELDS, eventFormSchema, toChanges, toCreateBody, toFormValues } from './event-form';
import type { EventFormValues } from './event-form';

const SERVER_ERRORS = {
  codes: { EVENT_CODE_TAKEN: 'code' },
  paths: { ticketPricePaise: 'price', seatsAvailable: 'seats' },
};

/** Creates an event, or edits the one passed in. */
export function EventFormDialog({ event, onClose }: { event?: TicketEvent; onClose: () => void }) {
  const { api } = useAuth();
  const showToast = useToast();
  const refresh = useRefreshData();
  const id = useId();
  // Fixed when the dialog opens, so changes are measured against what was shown.
  const [initial] = useState(() => toFormValues(event));
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema(event && initial)),
    defaultValues: initial,
  });

  async function save(values: EventFormValues) {
    if (!event) {
      await api.post('/api/events', toCreateBody(values));
      return `Created ${values.name}`;
    }
    const changes = toChanges(initial, values);
    if (Object.keys(changes).length === 0) {
      return 'Nothing to save';
    }
    await api.put(`/api/events/${event.id}`, changes);
    return `Saved changes to ${values.name}`;
  }

  const submit = handleSubmit(async (values) => {
    try {
      showToast(await save(values));
      refresh();
      onClose();
    } catch (error) {
      // A refusal such as "already started" means the list is out of date.
      refresh();
      showServerError(error, EVENT_FIELDS, setError, SERVER_ERRORS);
    }
  });

  return (
    <Modal labelledBy={`${id}-title`} onClose={onClose}>
      <h2 id={`${id}-title`} className="text-2xl font-extrabold">
        {event ? 'Edit event' : 'New event'}
      </h2>
      {errors.root && (
        <p role="alert" className="bg-coral/10 text-coral-dark mt-4 rounded-xl p-3 font-medium">
          {errors.root.message}
        </p>
      )}

      <form noValidate onSubmit={submit} className="mt-4 grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <TextField
            label="Code"
            data-autofocus
            autoCapitalize="characters"
            error={errors.code?.message}
            {...register('code')}
          />
        </div>
        <div className="col-span-2">
          <TextField label="Name" error={errors.name?.message} {...register('name')} />
        </div>
        <div className="col-span-2">
          <TextField label="Venue" error={errors.venue?.message} {...register('venue')} />
        </div>
        <div className="col-span-2">
          <label htmlFor={`${id}-category`} className="field-label">
            Category
          </label>
          <select
            id={`${id}-category`}
            className="field-input"
            aria-invalid={Boolean(errors.category)}
            aria-describedby={errors.category ? `${id}-category-error` : undefined}
            {...register('category')}
          >
            <option value="">Choose one</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_STYLES[category].label}
              </option>
            ))}
          </select>
          {errors.category && (
            <p id={`${id}-category-error`} className="field-error">
              {errors.category.message}
            </p>
          )}
        </div>
        <div className="col-span-2">
          <TextField
            label="Date and time"
            type="datetime-local"
            error={errors.startsAt?.message}
            {...register('startsAt')}
          />
        </div>
        <div className={event ? 'col-span-2' : ''}>
          <TextField
            label="Ticket price (₹)"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            error={errors.price?.message}
            {...register('price')}
          />
        </div>
        {!event && (
          <TextField
            label="Seats"
            type="number"
            inputMode="numeric"
            min={0}
            error={errors.seats?.message}
            {...register('seats')}
          />
        )}

        <div className="col-span-2 mt-2 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={isSubmitting}>
            {event ? 'Save changes' : 'Create event'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
