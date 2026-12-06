/**
 * The backend stores timestamps as UTC but serialises them without a timezone marker
 * (e.g. "2026-12-06T03:46:15"). `new Date()` reads such a string as LOCAL time, which shifts
 * every time by the viewer's UTC offset. These helpers read it as UTC, then show it in local time.
 */
export function parseServerDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const s = String(value).trim().replace(' ', 'T');
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(s);
  const d = new Date(hasZone ? s : `${s}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "06/12/2026 09:16 am" in the viewer's locale and timezone. */
export function formatDateTime(value, fallback = '-') {
  const d = parseServerDate(value);
  if (!d) return fallback;
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export function formatTime(value, fallback = '') {
  const d = parseServerDate(value);
  return d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : fallback;
}

export function formatDate(value, fallback = '-') {
  const d = parseServerDate(value);
  return d ? d.toLocaleDateString() : fallback;
}
