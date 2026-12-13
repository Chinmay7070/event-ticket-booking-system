import { useQuery } from '@tanstack/react-query';

/**
 * Stands in for another screen's cached query, to check that it is refreshed.
 * onFetch runs on the first load and on every reload.
 */
export function QueryProbe({ name, onFetch }: { name: string; onFetch: () => void }) {
  useQuery({
    queryKey: [name, 'probe'],
    queryFn: () => {
      onFetch();
      return Date.now();
    },
  });
  return null;
}
