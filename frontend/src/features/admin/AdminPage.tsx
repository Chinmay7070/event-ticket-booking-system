import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { LoadError } from '../../components/LoadError';
import { Pagination } from '../../components/Pagination';
import { useAuth } from '../auth/auth-context';
import { readPage } from '../events/filters';
import type { EventPage, TicketEvent } from '../events/types';
import { AddSeatsDialog } from './AddSeatsDialog';
import { DeleteEventDialog } from './DeleteEventDialog';
import { EventFormDialog } from './EventFormDialog';
import { EventTable } from './EventTable';
import type { EventAction } from './EventTable';

const PAGE_SIZE = 20;

type OpenDialog = { action: 'create' } | { action: EventAction; event: TicketEvent } | null;

export function AdminPage() {
  const { api } = useAuth();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<OpenDialog>(null);
  const page = readPage(params);
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: ['events', 'admin', page],
    queryFn: () => api.get<EventPage>('/api/events', { page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const close = () => setOpen(null);

  function results() {
    if (isPending) {
      return (
        <div
          role="status"
          aria-label="Loading events"
          className="ticket h-64 animate-pulse motion-reduce:animate-none"
        />
      );
    }
    if (error) {
      return <LoadError error={error} onRetry={() => void refetch()} />;
    }
    if (data.events.length === 0) {
      return (
        <p className="border-line rounded-2xl border border-dashed bg-white p-10 text-center">
          No upcoming events
        </p>
      );
    }
    return (
      <div className={isPlaceholderData ? 'opacity-60' : ''}>
        <EventTable events={data.events} onAction={(action, event) => setOpen({ action, event })} />
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold sm:text-4xl">Admin</h1>
        <button type="button" className="btn-primary" onClick={() => setOpen({ action: 'create' })}>
          New event
        </button>
      </div>
      <p className="text-muted mt-1">Upcoming events. Events that have started are locked.</p>
      <div className="mt-6" aria-busy={isPlaceholderData}>
        {results()}
      </div>
      {data && (
        <Pagination
          page={page}
          totalPages={data.pagination.totalPages}
          disabled={isPlaceholderData}
          onPage={(next) => setParams(next > 1 ? { page: String(next) } : {})}
        />
      )}
      {open?.action === 'create' && <EventFormDialog onClose={close} />}
      {open?.action === 'edit' && <EventFormDialog event={open.event} onClose={close} />}
      {open?.action === 'seats' && <AddSeatsDialog event={open.event} onClose={close} />}
      {open?.action === 'delete' && <DeleteEventDialog event={open.event} onClose={close} />}
    </>
  );
}
