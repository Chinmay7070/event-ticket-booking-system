const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A "YYYY-MM-DD" value from a date input as a moment in the user's time zone.
 * Undefined for anything that is not a real calendar date.
 */
function localTime(date: string, hours: number, minutes: number, seconds: number, ms: number) {
  const match = DATE_PATTERN.exec(date);
  if (!match) {
    return undefined;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const moment = new Date(year, month - 1, day, hours, minutes, seconds, ms);
  // Date rolls 30 February over to March; a rolled-over date was not real.
  const isReal = moment.getMonth() === month - 1 && moment.getDate() === day;
  return isReal ? moment : undefined;
}

/** The API range covering the picked days, from the first minute to the last. */
export function toDateRange(from?: string, to?: string): { from?: string; to?: string } {
  const start = localTime(from ?? '', 0, 0, 0, 0);
  const end = localTime(to ?? '', 23, 59, 59, 999);
  return {
    ...(start && { from: start.toISOString() }),
    ...(end && { to: end.toISOString() }),
  };
}
