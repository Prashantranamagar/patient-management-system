// The API stores and returns naive UTC ("2026-11-10T09:30:00"). The UI works in local time.

const HAS_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/i;

/** Parse an API datetime (naive UTC) into a Date. */
export function parseApiDate(value: string): Date {
  return new Date(HAS_OFFSET.test(value) ? value : `${value}Z`);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** API datetime -> value for <input type="datetime-local"> in the user's local time. */
export function toDatetimeLocalValue(apiValue: string): string {
  const date = parseApiDate(apiValue);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

/** <input type="datetime-local"> value (local time) -> UTC ISO string with Z for the API. */
export function datetimeLocalToUtcIso(localValue: string): string {
  // A date-time string without an offset is parsed as local time.
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid local datetime: ${localValue}`);
  }
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}
