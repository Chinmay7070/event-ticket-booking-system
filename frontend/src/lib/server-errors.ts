import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api-client';

/** How one form's fields relate to what the API reports. */
export interface ErrorMapping {
  /** Error codes that belong to a field, e.g. EMAIL_TAKEN to email. */
  codes?: Record<string, string>;
  /** API field names that the form calls something else. */
  paths?: Record<string, string>;
}

/**
 * Shows a failed submit where the user can act on it: on the field the server
 * named, otherwise above the form.
 */
export function showServerError<T extends FieldValues>(
  error: unknown,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
  { codes = {}, paths = {} }: ErrorMapping = {},
): void {
  let problems: { path: string; message: string }[] = [];
  if (error instanceof ApiError) {
    const field = codes[error.code];
    problems = field ? [{ path: field, message: error.message }] : error.details;
  }
  const onFields = problems
    .map(({ path, message }) => ({ path: paths[path] ?? path, message }))
    .filter(({ path }) => (fields as readonly string[]).includes(path));

  if (onFields.length === 0) {
    const message = error instanceof Error ? error.message : 'Something went wrong.';
    setError('root', { message });
    return;
  }
  onFields.forEach(({ path, message }, index) =>
    setError(path as Path<T>, { message }, { shouldFocus: index === 0 }),
  );
}
