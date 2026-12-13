/**
 * Where the services get the current time from. Passing it in keeps time-based
 * rules (no past events) deterministic in unit tests.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
