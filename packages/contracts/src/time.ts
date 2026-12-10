// Event times are entered as a wall-clock time in a chosen time zone (Sofia by
// default, where the community is) and stored in UTC; every viewer then sees
// them in their own zone. Plain Intl, no zod: safe to import in the browser.

/** Default zone for entering event times. */
export const EVENT_TIME_ZONE = 'Europe/Sofia';

/** Zones offered first when entering an event time. */
export const COMMON_TIME_ZONES: readonly string[] = [
  'Europe/Sofia',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Asia/Seoul',
  'Australia/Sydney',
  'UTC',
];

/** The zone's offset from UTC, in ms, at the given instant (+2 h in Sofia in winter). */
export function zoneOffsetMs(zone: string, at: number): number {
  const name =
    new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  if (!match) return 0; // "GMT" itself.
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return (match[1] === '-' ? -1 : 1) * minutes * 60_000;
}

/**
 * A wall-clock time in a zone ("2027-01-16T19:00", as a datetime-local input
 * gives it) to a UTC ISO string. Null if the input is not such a time.
 */
export function zonedTimeToUtc(local: string, zone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const asUtc = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  if (Number.isNaN(asUtc)) return null;
  // The offset at the guess can be the other side of a DST change; one more pass settles it.
  let utc = asUtc - zoneOffsetMs(zone, asUtc);
  utc = asUtc - zoneOffsetMs(zone, utc);
  return new Date(utc).toISOString();
}

/** A UTC instant as the wall-clock time a datetime-local input shows, in a zone. */
export function utcToZonedTime(iso: string, zone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** True for a time zone name Intl knows, e.g. "Europe/Sofia". */
export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone.length > 0;
  } catch {
    return false;
  }
}

/** The time zone's city, for labels: "America/New_York" -> "New York". */
export function zoneCity(zone: string): string {
  return (zone.split('/').at(-1) ?? zone).replace(/_/g, ' ');
}
