import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { LoadError } from '../../components/LoadError';
import { Pagination } from '../../components/Pagination';
import { useAuth } from '../auth/auth-context';
import { BookingDialog } from '../bookings/BookingDialog';
import { EventCard } from './EventCard';
import { FilterBar } from './FilterBar';
import { FILTER_KEYS, toEventRequest } from './filters';
import type { FilterKey } from './filters';
import type { EventPage, TicketEvent } from './types';

const GRID = 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3';

function Skeletons() {
  return (
    <div role="status" aria-label="Loading events" className={GRID}>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="ticket h-64 animate-pulse p-5 motion-reduce:animate-none">
          <div className="bg-line h-5 w-24 rounded-full" />
          <div className="bg-line mt-5 h-7 w-3/4 rounded" />
          <div className="bg-line mt-3 h-4 w-1/2 rounded" />
          <div className="bg-line mt-auto h-11 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function DashboardPage() {
  const { api } = useAuth();
  const [params, setParams] = useSearchParams();
  const [booking, setBooking] = useState<TicketEvent | null>(null);
  const request = toEventRequest(params);
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: ['events', request],
    queryFn: () => api.get<EventPage>(request.path, request.query),
    // Keeps the current cards on screen while the next page or search loads.
    placeholderData: keepPreviousData,
  });
  const filtered = FILTER_KEYS.some((key) => params.has(key));
  // The dialog shows the newest copy of its event. An event that has left the
  // list (it started, say) keeps the copy it was opened with.
  const bookingEvent = data?.events.find((event) => event.id === booking?.id) ?? booking;

  function setFilter(key: FilterKey, value: string) {
    const next = new URLSearchParams(params);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    next.delete('page');
    // Refining text that is already there replaces the history entry, so that
    // back does not step through every pause in typing.
    const replace = key !== 'category' && params.has(key) && value !== '';
    setParams(next, { replace });
  }

  function setPage(page: number) {
    const next = new URLSearchParams(params);
    if (page > 1) {
      next.set('page', String(page));
    } else {
      next.delete('page');
    }
    setParams(next);
  }

  function results() {
    if (isPending) {
      return <Skeletons />;
    }
    if (error) {
      return <LoadError error={error} onRetry={() => void refetch()} />;
    }
    if (data.events.length === 0) {
      return (
        <div className="border-line rounded-2xl border border-dashed bg-white p-10 text-center">
          <p className="font-display text-xl font-bold">
            {filtered ? 'No events match your filters' : 'No upcoming events yet'}
          </p>
          <p className="text-muted mt-1">
            {filtered ? 'Try widening the dates or the price range.' : 'Please check back soon.'}
          </p>
        </div>
      );
    }
    const now = new Date();
    return (
      <ul className={`${GRID} ${isPlaceholderData ? 'opacity-60' : ''}`}>
        {data.events.map((event) => (
          <li key={event.id}>
            <EventCard event={event} now={now} onBook={setBooking} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <h1 className="text-3xl font-extrabold sm:text-4xl">Upcoming events</h1>
      <div className="mt-5">
        <FilterBar params={params} onChange={setFilter} onClear={() => setParams({})} />
      </div>
      <div className="mt-6" aria-busy={isPlaceholderData}>
        {results()}
      </div>
      {data && (
        <Pagination
          page={data.pagination.page}
          totalPages={data.pagination.totalPages}
          disabled={isPlaceholderData}
          onPage={setPage}
        />
      )}
      {bookingEvent && <BookingDialog event={bookingEvent} onClose={() => setBooking(null)} />}
    </>
  );
}
