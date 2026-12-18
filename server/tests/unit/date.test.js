import { calculateElapsedCalendarDays, getCalendarDateInTimezone, isValidTimezone } from '../../src/utils/date.js';

describe('Date and calendar-day calculation', () => {
  test('same calendar day is day 0', () => {
    expect(
      calculateElapsedCalendarDays('2026-01-01T00:05:00Z', '2026-01-01T23:55:00Z', 'UTC')
    ).toBe(0);
  });

  test('day 14 and day 15 boundaries in UTC', () => {
    expect(
      calculateElapsedCalendarDays('2026-01-01T10:00:00Z', '2026-01-15T23:59:59Z', 'UTC')
    ).toBe(14);
    expect(
      calculateElapsedCalendarDays('2026-01-01T10:00:00Z', '2026-01-16T00:00:01Z', 'UTC')
    ).toBe(15);
  });

  test('day 21 demo scenario (Jan 1 -> Jan 22)', () => {
    expect(
      calculateElapsedCalendarDays('2026-01-01T10:00:00Z', '2026-01-22T10:00:00Z', 'UTC')
    ).toBe(21);
  });

  test('respects configured organization timezone around midnight', () => {
    // 2026-01-01T19:00:00Z is already 2026-01-02 00:30 in Asia/Kolkata (+05:30)
    const cal = getCalendarDateInTimezone('2026-01-01T19:00:00Z', 'Asia/Kolkata');
    expect(cal.dateString).toBe('2026-01-02');
    expect(
      calculateElapsedCalendarDays('2026-01-01T19:00:00Z', '2026-01-16T10:00:00Z', 'Asia/Kolkata')
    ).toBe(14);
  });

  test('handles spring-forward DST transition without off-by-one error', () => {
    // America/New_York springs forward on 2026-03-08 (23-hour day)
    expect(
      calculateElapsedCalendarDays(
        '2026-03-01T12:00:00-05:00',
        '2026-03-15T12:00:00-04:00',
        'America/New_York'
      )
    ).toBe(14);
  });

  test('validates IANA timezones', () => {
    expect(isValidTimezone('Asia/Kolkata')).toBe(true);
    expect(isValidTimezone('Invalid/Zone_XYZ')).toBe(false);
  });
});
