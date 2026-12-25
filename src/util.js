const dhakaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit'
});

/** Calendar date in Bangladesh as YYYY-MM-DD. All "past or upcoming" checks use this. */
export function today(at = new Date()) {
  return dhakaDate.format(at);
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function slugify(text) {
  return String(text ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

/**
 * Normalizes a phone number to +<country><number>. Bangladesh mobiles may be typed locally
 * (01XXXXXXXXX). Other countries must include a leading +. Returns null when invalid.
 */
export function normalizePhone(value) {
  if (typeof value !== 'string') return null;
  if (!/^\+?[0-9\s()-]{8,24}$/.test(value.trim())) return null;
  const hasPlus = value.trim().startsWith('+');
  const digits = value.replace(/\D/g, '');
  if (/^01[3-9]\d{8}$/.test(digits) && !hasPlus) return '+88' + digits;
  if (/^8801[3-9]\d{8}$/.test(digits)) return '+' + digits;
  if (hasPlus && !digits.startsWith('880') && /^[1-9]\d{7,14}$/.test(digits)) return '+' + digits;
  return null;
}
