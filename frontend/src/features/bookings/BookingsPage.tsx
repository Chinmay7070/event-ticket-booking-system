import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LoadError } from '../../components/LoadError';
import { Pagination } from '../../components/Pagination';
import { useAuth } from '../auth/auth-context';
import { readPage } from '../events/filters';
import type { Pagination as PageInfo } from '../events/types';
import { BookingCard } from './BookingCard';
import { CancelBookingDialog } from './CancelBookingDialog';
import type { Booking } from './types';

const PAGE_SIZE = 10;
const GRID = 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3';

export function BookingsPage() {
  const { api } = useAuth();
  const [params, setParams] = useSearchParams();
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const page = readPage(params);
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: ['bookings', page],
    queryFn: () =>
      api.get<{ bookings: Booking[]; pagination: PageInfo }>('/api/bookings/me', {
        page,
        pageSize: PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });

  function results() {
    if (isPending) {
      return (
        <div role="status" aria-label="Loading your bookings" className={GRID}>
          {[0, 1, 2].map((index) => (
            <div key={index} className="ticket h-64 animate-pulse motion-reduce:animate-none" />
          ))}
        </div>
      );
    }
    if (error) {
      return <LoadError error={error} onRetry={() => void refetch()} />;
    }
    if (data.pagination.total === 0) {
      return (
        <div className="border-line rounded-2xl border border-dashed bg-white p-10 text-center">
          <p className="font-display text-xl font-bold">You have no bookings yet</p>
          <Link to="/" className="btn-primary mt-4">
            Browse events
          </Link>
        </div>
      );
    }
    return (
      <ul className={`${GRID} ${isPlaceholderData ? 'opacity-60' : ''}`}>
        {data.bookings.map((booking) => (
          <li key={booking.id}>
            <BookingCard booking={booking} onCancel={() => setCancelling(booking)} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <h1 className="text-3xl font-extrabold sm:text-4xl">My Bookings</h1>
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
      {cancelling && (
        <CancelBookingDialog booking={cancelling} onClose={() => setCancelling(null)} />
      )}
    </>
  );
}
