export type Bookability = { bookable: true } | { bookable: false; reason: string };

/**
 * Whether the Book button should work, and what to tell the user when not.
 * The server applies the same rules; this only saves a pointless request.
 */
export function isBookable(
  event: { seatsAvailable: number; startsAt: string },
  now: Date,
): Bookability {
  // Checked first: a started event never becomes bookable again.
  if (Date.parse(event.startsAt) <= now.getTime()) {
    return { bookable: false, reason: 'This event has already started' };
  }
  if (event.seatsAvailable <= 0) {
    return { bookable: false, reason: 'Sold out' };
  }
  return { bookable: true };
}
