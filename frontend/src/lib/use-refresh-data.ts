import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

/**
 * After a change, both the events and the bookings on screen may be out of date:
 * seat counts move with bookings, and bookings show their event's details.
 */
export function useRefreshData() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['bookings'] });
  }, [queryClient]);
}
