// Input rules shared by the API routes. A rule takes the raw JSON value (undefined when missing)
// and returns the value to store, or throws with a message for that field.
import { HttpError } from '../http/errors.js';
import { isDate, normalizePhone } from '../util.js';

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

class Invalid extends Error {}
const fail = message => { throw new Invalid(message); };
const blank = raw => raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');

export function invalid(fields) {
  return new HttpError(400, 'Check the highlighted fields', { fields });
}

/**
 * Applies `rules` to `body` and returns only the named values, so unknown keys can never be stored.
 * With `partial`, keys the body does not contain are left out (PATCH).
 */
export function validate(body, rules, { partial = false } = {}) {
  const values = {};
  const fields = {};
  for (const [name, rule] of Object.entries(rules)) {
    const present = Object.hasOwn(body, name);
    if (partial && !present) continue;
    try {
      values[name] = rule(present ? body[name] : undefined);
    } catch (error) {
      if (!(error instanceof Invalid)) throw error;
      fields[name] = error.message;
    }
  }
  if (Object.keys(fields).length) throw invalid(fields);
  return values;
}

export function text(max, { required = false, multiline = false, min = 0 } = {}) {
  return raw => {
    const given = raw ?? '';
    if (typeof given !== 'string') fail('Must be text');
    const value = multiline ? given.replace(/\r\n?/g, '\n').trim() : given.replace(/\s+/g, ' ').trim();
    if (CONTROL.test(value)) fail('Contains characters that are not allowed');
    if (required && !value) fail('Required');
    if (value && value.length < min) fail(`Use at least ${min} characters`);
    if (value.length > max) fail(`Use at most ${max} characters`);
    return value;
  };
}

/** Newline-separated text with blank lines removed. */
export function lines(maxLines, maxLength) {
  const whole = text(maxLines * (maxLength + 1) + 200, { multiline: true });
  return raw => {
    const list = whole(raw).split('\n').map(line => line.trim()).filter(Boolean);
    if (list.length > maxLines) fail(`Use at most ${maxLines} lines`);
    if (list.some(line => line.length > maxLength)) fail(`Keep each line under ${maxLength} characters`);
    return list.join('\n');
  };
}

export function integer(min, max, { required = false, fallback = null } = {}) {
  return raw => {
    if (blank(raw)) {
      if (required) fail('Required');
      return fallback;
    }
    const value = typeof raw === 'string' && /^\s*\d+\s*$/.test(raw) ? Number(raw) : raw;
    if (!Number.isInteger(value)) fail('Enter a whole number');
    if (value < min || value > max) fail(`Enter a number from ${min} to ${max}`);
    return value;
  };
}

/** Optional id of another record; null when empty. */
export const reference = () => integer(1, Number.MAX_SAFE_INTEGER);

/** Stored as 1 or 0. */
export function flag(fallback = 0) {
  return raw => {
    if (raw === undefined || raw === null || raw === '') return fallback;
    if (raw === true || raw === 1 || raw === '1' || raw === 'true') return 1;
    if (raw === false || raw === 0 || raw === '0' || raw === 'false') return 0;
    fail('Choose yes or no');
  };
}

export function choice(values, { required = false, fallback = null } = {}) {
  return raw => {
    if (blank(raw)) {
      if (required) fail('Required');
      return fallback;
    }
    if (!values.includes(raw)) fail(`Choose one of: ${values.join(', ')}`);
    return raw;
  };
}

export function date({ required = false } = {}) {
  return raw => {
    if (blank(raw)) {
      if (required) fail('Required');
      return null;
    }
    if (!isDate(raw) || raw < '2000-01-01' || raw > '2100-12-31') fail('Enter a date as YYYY-MM-DD');
    return raw;
  };
}

export function phone({ required = false } = {}) {
  return raw => {
    if (blank(raw)) {
      if (required) fail('Required');
      return '';
    }
    return normalizePhone(raw) ?? fail('Enter a valid mobile number');
  };
}

export function email() {
  const base = text(254);
  return raw => {
    const value = base(raw).toLowerCase();
    if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) fail('Enter a valid email address');
    return value;
  };
}

/** Empty, or an http(s) address without embedded credentials. */
export function webUrl(max = 500) {
  const base = text(max);
  return raw => {
    const value = base(raw);
    if (!value) return '';
    const url = URL.canParse(value) ? new URL(value) : null;
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      fail('Enter a web address starting with http:// or https://');
    }
    if (url.href.length > max) fail(`Use at most ${max} characters`);
    return url.href;
  };
}

/** A short lowercase identifier; `fallback` when empty. */
export function slug(max, fallback = '') {
  const base = text(max);
  return raw => {
    const value = base(raw).toLowerCase();
    if (value && !/^[a-z0-9-]+$/.test(value)) fail('Use letters, numbers and hyphens');
    return value || fallback;
  };
}

export function slugList(max) {
  return raw => {
    if (raw === undefined || raw === null || raw === '') return [];
    if (!Array.isArray(raw) || raw.some(item => typeof item !== 'string' || item.length > 60)) fail('Choose from the list');
    const list = [...new Set(raw)];
    if (list.length > max) fail(`Choose at most ${max}`);
    return list;
  };
}

export function password() {
  return raw => {
    if (typeof raw !== 'string' || !raw) fail('Required');
    if (raw.length < 8 || raw.length > 200) fail('Use 8 to 200 characters');
    return raw;
  };
}

/** A record id from the URL. Anything else is simply not found. */
export function paramId(value) {
  if (!/^[1-9]\d{0,11}$/.test(value)) throw new HttpError(404, 'Not found');
  return Number(value);
}

export function pageNumber(value) {
  return /^[1-9]\d{0,5}$/.test(value ?? '') ? Number(value) : 1;
}

/** Makes user text safe inside a LIKE pattern used with ESCAPE '\'. */
export function likePattern(value) {
  return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}
