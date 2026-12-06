/**
 * The backend stores timestamps as UTC but serialises them without a timezone marker
 * (e.g. "2026-12-06T03:46:15"). `new Date()` reads such a string as LOCAL time, which shifts
 * every time by the viewer's UTC offset. These helpers read it as UTC, then show it in local time.
 */
export function parseServerDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  let s = String(value).trim().replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += 'T00:00:00'; // a bare date means that calendar day, read as UTC
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(s);
  const d = new Date(hasZone ? s : `${s}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Dates are always day/month/year (06/12/2026), whatever the browser's language. */
const DATE_OPTIONS = { day: '2-digit', month: '2-digit', year: 'numeric' };

function dmy(d) {
  return d.toLocaleDateString('en-GB', DATE_OPTIONS);
}

/** "06/12/2026 09:16 AM": day/month/year, then the time in the viewer's timezone. */
export function formatDateTime(value, fallback = '-') {
  const d = parseServerDate(value);
  if (!d) return fallback;
  return `${dmy(d)} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export function formatTime(value, fallback = '') {
  const d = parseServerDate(value);
  return d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : fallback;
}

export function formatDate(value, fallback = '-') {
  const d = parseServerDate(value);
  if (!d) return fallback;
  // A bare date (no time) is a calendar day: show it as written, not shifted by the viewer's timezone.
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value).trim()) ? d.toLocaleDateString('en-GB', { ...DATE_OPTIONS, timeZone: 'UTC' }) : dmy(d);
}
