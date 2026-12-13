/**
 * <input type="datetime-local"> holds "YYYY-MM-DDTHH:mm" in the user's own time
 * zone, while the API speaks ISO 8601. These convert between the two.
 */
const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/;

const pad = (value: number) => String(value).padStart(2, '0');

/** To the minute, which is all the input offers. */
export function toLocalInput(iso: string): string {
  const moment = new Date(iso);
  const date = `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
  return `${date}T${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
}

/** Undefined for anything that is not a real date and time. */
export function fromLocalInput(value: string): string | undefined {
  const match = LOCAL_PATTERN.exec(value);
  if (!match) {
    return undefined;
  }
  const [year = 0, month = 0, day = 0, hours = 0, minutes = 0] = match.slice(1).map(Number);
  const moment = new Date(year, month - 1, day, hours, minutes);
  // Date rolls 30 February over to March (and reads year 27 as 1927).
  const isReal =
    moment.getFullYear() === year &&
    moment.getMonth() === month - 1 &&
    moment.getDate() === day &&
    moment.getHours() === hours;
  return isReal ? moment.toISOString() : undefined;
}
