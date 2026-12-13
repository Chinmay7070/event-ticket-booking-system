import { useMutation } from '@tanstack/react-query';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast-context';
import { plural } from '../../lib/plural';
import { useRefreshData } from '../../lib/use-refresh-data';
import { useAuth } from '../auth/auth-context';
import type { Booking } from './types';

export function CancelBookingDialog({
  booking,
  onClose,
}: {
  booking: Booking;
  onClose: () => void;
}) {
  const { api } = useAuth();
  const showToast = useToast();
  const refresh = useRefreshData();
  const tickets = plural(booking.tickets, 'ticket');

  const cancellation = useMutation({
    mutationFn: () => api.post(`/api/bookings/${booking.id}/cancel`),
    onSuccess: () => showToast(`Cancelled ${tickets} for ${booking.event.name}`),
    // Also after a refusal: it means what is on screen is out of date.
    onSettled: refresh,
  });

  return (
    <ConfirmDialog
      title="Cancel booking"
      message={`Cancel ${tickets} for ${booking.event.name}? The seats will be released.`}
      confirmLabel={booking.tickets === 1 ? 'Cancel ticket' : 'Cancel tickets'}
      dismissLabel="Keep booking"
      pending={cancellation.isPending}
      error={cancellation.error?.message}
      onConfirm={() => cancellation.mutate(undefined, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}
