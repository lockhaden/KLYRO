import { describe, expect, it } from 'vitest';
import { utcToZonedTime, zonedTimeToUtc } from '@tacticians-arena/contracts';

describe('event times entered in a time zone', () => {
  it('turns 19:00 Sofia into UTC in winter and in summer', () => {
    expect(zonedTimeToUtc('2027-01-16T19:00', 'Europe/Sofia')).toBe('2027-01-16T17:00:00.000Z');
    expect(zonedTimeToUtc('2027-07-10T19:00', 'Europe/Sofia')).toBe('2027-07-10T16:00:00.000Z');
    expect(zonedTimeToUtc('2027-01-16T19:00', 'America/New_York')).toBe('2027-01-17T00:00:00.000Z');
  });

  it('gets the day of a DST change right', () => {
    // Sofia moves to summer time at 03:00 on 28 March 2027, New York at 02:00 on 14 March.
    expect(zonedTimeToUtc('2027-03-28T19:00', 'Europe/Sofia')).toBe('2027-03-28T16:00:00.000Z');
    expect(zonedTimeToUtc('2027-03-28T01:00', 'Europe/Sofia')).toBe('2027-03-27T23:00:00.000Z');
    expect(zonedTimeToUtc('2027-03-14T20:00', 'America/New_York')).toBe('2027-03-15T00:00:00.000Z');
  });

  it('round-trips what the form shows', () => {
    for (const zone of ['Europe/Sofia', 'America/Los_Angeles', 'Asia/Seoul', 'UTC']) {
      const utc = zonedTimeToUtc('2027-10-31T19:00', zone)!;
      expect(utcToZonedTime(utc, zone)).toBe('2027-10-31T19:00');
    }
    expect(utcToZonedTime('2027-01-16T17:00:00.000Z', 'America/New_York')).toBe('2027-01-16T12:00');
  });

  it('refuses input that is not a date and time', () => {
    expect(zonedTimeToUtc('', 'Europe/Sofia')).toBeNull();
    expect(zonedTimeToUtc('tomorrow', 'Europe/Sofia')).toBeNull();
  });
});
