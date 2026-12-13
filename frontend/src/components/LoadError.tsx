import { ApiError } from '../lib/api-client';

/** A failed load: what the server said and a way to try again. */
export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const details = error instanceof ApiError ? error.details : [];
  return (
    <div role="alert" className="border-coral/40 rounded-2xl border bg-white p-6 text-center">
      <p className="font-display text-coral-dark text-xl font-bold">{error.message}</p>
      {details.length > 0 && (
        <ul className="mt-2">
          {details.map((detail) => (
            <li key={detail.path + detail.message}>{detail.message}</li>
          ))}
        </ul>
      )}
      <button type="button" className="btn-primary mt-4" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
