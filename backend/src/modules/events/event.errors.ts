import { AppError } from '../../shared/errors/app-error.js';

/** Answers about an event that both the events and the bookings modules give. */

export const eventNotFound = () =>
  AppError.notFound('Event not found', { code: 'EVENT_NOT_FOUND' });

/** An event has started once its start time is now or earlier. */
export const eventAlreadyStarted = () =>
  AppError.conflict('This event has already started', { code: 'EVENT_ALREADY_STARTED' });
