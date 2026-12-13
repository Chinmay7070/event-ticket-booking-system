import { useMutation } from '@tanstack/react-query';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast-context';
import { ApiError } from '../../lib/api-client';
import { useRefreshData } from '../../lib/use-refresh-data';
import { useAuth } from '../auth/auth-context';
import type { TicketEvent } from '../events/types';

function explain(error: Error): string {
  return error instanceof ApiError && error.code === 'EVENT_HAS_BOOKINGS'
    ? "This event has bookings and can't be deleted"
    : error.message;
}

export function DeleteEventDialog({ event, onClose }: { event: TicketEvent; onClose: () => void }) {
  const { api } = useAuth();
  const showToast = useToast();
  const refresh = useRefreshData();

  const deletion = useMutation({
    mutationFn: () => api.delete(`/api/events/${event.id}`),
    onSuccess: () => showToast(`Deleted ${event.name}`),
    onSettled: refresh,
  });

  return (
    <ConfirmDialog
      title="Delete event"
      message={`Delete ${event.name}? This cannot be undone.`}
      confirmLabel="Delete event"
      dismissLabel="Keep event"
      pending={deletion.isPending}
      error={deletion.error ? explain(deletion.error) : undefined}
      onConfirm={() => deletion.mutate(undefined, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}
