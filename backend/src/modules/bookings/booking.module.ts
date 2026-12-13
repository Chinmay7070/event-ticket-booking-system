import type { RequestHandler, Router } from 'express';
import type { Clock } from '../../shared/utils/clock.js';
import { createBookingController } from './booking.controller.js';
import type { BookingRepository } from './booking.repository.js';
import { createBookingRouter } from './booking.routes.js';
import { createBookingService } from './booking.service.js';

export interface BookingsModuleDependencies {
  bookings: BookingRepository;
  clock: Clock;
  /** Comes from the auth module. */
  authenticate: RequestHandler;
}

/** Wires the bookings pieces together and returns the router to mount at /api. */
export function createBookingsModule({
  bookings,
  clock,
  authenticate,
}: BookingsModuleDependencies): {
  router: Router;
} {
  const service = createBookingService({ bookings, clock });
  const controller = createBookingController(service);

  return { router: createBookingRouter({ controller, authenticate }) };
}
