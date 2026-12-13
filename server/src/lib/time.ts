/**
 * Civil-date helpers that are independent from the server's own timezone.
 *
 * The app stores `spent_on` / `settled_on` as civil dates (`YYYY-MM-DD`) chosen
 * by the user, so "today" must be computed in the configured app timezone rather
 * than in the process timezone. This avoids treating "yesterday" as exactly 24
 * hours ago and keeps month boundaries stable across DST changes.
 */

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Returns the civil date/time components of `date` in `timeZone`. */
export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = formatterFor(timeZone).formatToParts(date);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  // Some ICU builds report midnight as hour 24 with hourCycle h23; normalize it.
  const hour = read('hour') % 24;
  return { year: read('year'), month: read('month'), day: read('day'), hour };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` civil date of `date` in `timeZone`. */
export function todayInZone(date: Date, timeZone: string): string {
  const { year, month, day } = zonedParts(date, timeZone);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Number of days in a 1-based month. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** `YYYY-MM` key for a 1-based year/month. */
export function monthKeyOf(year: number, month: number): string {
  return `${year}-${pad2(month)}`;
}
