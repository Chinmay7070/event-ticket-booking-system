const eventTime = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

/** A start time in the viewer's zone, with the zone named. */
export const formatDateTime = (iso: string) => eventTime.format(new Date(iso));
