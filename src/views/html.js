// Tiny escaping template. Every interpolated value is HTML-escaped unless it is itself
// the result of html`` or raw(). Use raw() only for trusted, application-made markup.
export class Raw {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ENTITIES[ch]);
export const raw = value => new Raw(String(value));

function render(value) {
  if (value === null || value === undefined || value === false || value === true) return '';
  if (value instanceof Raw) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return escapeHtml(value);
}

export function html(strings, ...values) {
  return new Raw(strings.reduce((out, part, i) => out + part + (i < values.length ? render(values[i]) : ''), ''));
}

/** Safe JSON-LD block. "<" is encoded so content cannot close the script element. */
export function jsonLd(data) {
  return raw(`<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`);
}
