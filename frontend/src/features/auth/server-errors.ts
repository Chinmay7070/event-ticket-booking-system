import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '../../lib/api-client';

/**
 * Shows a failed submit where the user can act on it: on the field the server
 * named, otherwise above the form.
 */
export function showServerError<T extends FieldValues>(
  error: unknown,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
): void {
  const problems =
    error instanceof ApiError
      ? error.code === 'EMAIL_TAKEN'
        ? [{ path: 'email', message: error.message }]
        : error.details
      : [];
  const onFields = problems.filter(({ path }) => (fields as readonly string[]).includes(path));

  if (onFields.length === 0) {
    const message = error instanceof Error ? error.message : 'Something went wrong.';
    setError('root', { message });
    return;
  }
  onFields.forEach(({ path, message }, index) =>
    setError(path as Path<T>, { message }, { shouldFocus: index === 0 }),
  );
}
