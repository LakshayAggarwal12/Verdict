/**
 * Extracts calendar date components (year, month, day) in the specified IANA timezone.
 * Completely independent of machine-local timezone.
 *
 * @param {string|Date} input
 * @param {string} timeZone
 * @returns {{ year: number, month: number, day: number, dateString: string }}
 */
export function getCalendarDateInTimezone(input, timeZone = 'UTC') {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid timestamp: ${String(input)}`);
  }

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  const parts = formatter.formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);

  return {
    year,
    month,
    day,
    dateString: `${map.year}-${map.month}-${map.day}`
  };
}

/**
 * Calculates elapsed calendar days between two timestamps in a given IANA timezone.
 * Purchase date is day 0; the following calendar date is day 1.
 * Uses UTC midnight of the calendar date strings so DST transitions never cause off-by-one errors.
 *
 * @param {string|Date} purchaseAt
 * @param {string|Date} requestAt
 * @param {string} timeZone
 * @returns {number}
 */
export function calculateElapsedCalendarDays(purchaseAt, requestAt, timeZone = 'UTC') {
  const p = getCalendarDateInTimezone(purchaseAt, timeZone);
  const r = getCalendarDateInTimezone(requestAt, timeZone);

  const pUtc = Date.UTC(p.year, p.month - 1, p.day);
  const rUtc = Date.UTC(r.year, r.month - 1, r.day);
  return Math.round((rUtc - pUtc) / 86400000);
}

export function isValidTimezone(timeZone) {
  try {
    Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}
