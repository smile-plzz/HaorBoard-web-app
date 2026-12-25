// Server-side building blocks that match public/css/components.css. Reference: docs/DESIGN.md.
// Every helper returns html`` (Raw) unless its name starts with "format", "safe" or ends with "Url"/"Text".
import { html, raw } from './html.js';

export const THEMES = ['blue', 'green', 'gold'];

export const STATUS_LABELS = {
  draft: 'Draft',
  pending: 'Waiting for review',
  published: 'Published',
  rejected: 'Not approved',
  suspended: 'Suspended',
  archived: 'Archived'
};

const UNIT_FALLBACK = {
  person: 'per person', room: 'per room', boat: 'whole boat, per trip',
  night: 'per night', package: 'per trip package', custom: 'see details'
};

/* ---------- Formatting ---------- */
const amountFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const formatBDT = amount => `৳${amountFormat.format(amount)}`;

/** "2027-01-12" or a timestamp starting with it becomes "12 Jan 2027". Invalid input gives ''. */
export function formatDate(value) {
  const date = new Date(`${String(value ?? '').slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

export function formatPhone(phone) {
  const match = /^\+880(\d{4})(\d{6})$/.exec(phone || '');
  return match ? `+880 ${match[1]}-${match[2]}` : String(phone || '');
}

export function durationText(duration) {
  if (!duration) return '';
  const { days, nights, type } = duration;
  if (type === 'day' || !nights) return 'Day trip';
  return `${days} ${days === 1 ? 'day' : 'days'}, ${nights} ${nights === 1 ? 'night' : 'nights'}`;
}

/** Returns the URL only when it is http or https, otherwise ''. Use for operator-supplied links. */
export function safeUrl(value) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol) ? String(value) : '';
  } catch {
    return '';
  }
}

export function whatsappUrl(digits, message) {
  const number = String(digits || '').replace(/\D/g, '');
  return `https://wa.me/${number}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
}

// Attribute bag for helpers. Inline styles and event handlers are refused because of the CSP.
function attributes(attrs = {}) {
  return Object.entries(attrs).map(([name, value]) => {
    if (value === false || value === null || value === undefined) return '';
    if (!/^[a-zA-Z][\w:-]*$/.test(name) || /^(on|style$)/i.test(name)) throw new Error(`Attribute not allowed: ${name}`);
    return value === true ? raw(` ${name}`) : html` ${raw(name)}="${value}"`;
  });
}

const heading = (level, className, content) => {
  const tag = raw(`h${Math.min(6, Math.max(1, Number(level) || 2))}`);
  return html`<${tag} class="${className}">${content}</${tag}>`;
};

/* ---------- Badges and chips ---------- */
export const badge = (text, tone = 'info') => html`<span class="badge badge--${tone}">${text}</span>`;

export function statusBadge(status) {
  return Object.hasOwn(STATUS_LABELS, status) ? badge(STATUS_LABELS[status], status) : badge(status ?? 'Unknown', 'draft');
}

export const demoBadge = () => badge('Demonstration listing', 'demo');

export function chipList(items) {
  if (!items?.length) return '';
  return html`<ul class="chip-list">${items.map(item => html`<li class="chip">${typeof item === 'string' ? item : item.name ?? item.label}</li>`)}</ul>`;
}

/** An active filter shown as a link that removes it. */
export const removableChip = (label, href) =>
  html`<a class="chip chip--removable" href="${href}"><span class="visually-hidden">Remove filter: </span>${label}</a>`;

/* ---------- Price ---------- */
/**
 * An amount is always printed with its unit. `price` is the API Price object.
 * Options: from (prefix "From"), size ('sm' | 'lg'), emptyText, showLabel.
 */
export function priceTag(price, { from = false, size, emptyText = 'Ask the operator for the price', showLabel = true } = {}) {
  if (!price) return html`<span class="price price--missing">${emptyText}</span>`;
  const unit = price.unit || price.label || UNIT_FALLBACK[price.basis] || '';
  return html`<span class="price${size ? ` price--${size}` : ''}">${from ? html`<span class="price__from">From</span> ` : ''}<span class="price__amount"><span aria-hidden="true">৳</span><span class="visually-hidden">BDT </span>${amountFormat.format(price.amount)}</span> <span class="price__unit">${unit}</span>${showLabel && price.label && price.label !== unit ? html` <span class="price__label">(${price.label})</span>` : ''}${price.guests_included ? html` <span class="price__note">· ${price.guests_included} guests included</span>` : ''}${price.valid_date ? html` <span class="price__note">· for ${formatDate(price.valid_date)}</span>` : ''}</span>`;
}

export function priceList(prices, options) {
  if (!prices?.length) return priceTag(null, options);
  return html`<ul class="price-list">${prices.map(price => html`<li>${priceTag(price, options)}</li>`)}</ul>`;
}

/* ---------- Photos and boat cards ---------- */
export function photoPlaceholder(theme, { alt = '', note = true } = {}) {
  const safe = THEMES.includes(theme) ? theme : 'blue';
  return html`<span class="placeholder"><img src="/img/boat-placeholder-${safe}.svg" alt="${alt}" width="800" height="500" loading="lazy">${note ? html`<span class="placeholder__note">Illustration, not a photo</span>` : ''}</span>`;
}

/** `boat` is an API BoatCard. */
export function boatCard(boat, { headingLevel = 3 } = {}) {
  const tag = raw(`h${Math.min(6, Math.max(2, Number(headingLevel) || 3))}`);
  const eyebrow = [boat.category?.name, boat.location].filter(Boolean).join(' · ');
  const meta = [
    boat.total_capacity ? `Up to ${boat.total_capacity} guests` : '',
    boat.room_count ? `${boat.room_count} ${boat.room_count === 1 ? 'room' : 'rooms'}` : '',
    boat.has_ac ? 'AC rooms' : '',
    durationText(boat.duration),
    boat.next_date ? `Next advertised departure ${formatDate(boat.next_date)}` : ''
  ].filter(Boolean);
  return html`<article class="card card--link">
<div class="card__media">${boat.cover ? html`<img src="${boat.cover}" alt="Photo of ${boat.name}" width="800" height="500" loading="lazy">` : photoPlaceholder(boat.theme)}
${boat.is_demo || boat.featured ? html`<div class="card__badges">${boat.is_demo ? demoBadge() : ''}${boat.featured ? badge('Featured', 'featured') : ''}</div>` : ''}</div>
<div class="card__body">
${eyebrow ? html`<p class="card__eyebrow">${eyebrow}</p>` : ''}
<${tag} class="card__title"><a href="/boats/${encodeURIComponent(boat.slug)}">${boat.name}</a></${tag}>
${boat.tagline ? html`<p class="card__text">${boat.tagline}</p>` : ''}
${meta.length ? html`<ul class="card__meta">${meta.map(item => html`<li>${item}</li>`)}</ul>` : ''}
<div class="card__footer">${priceTag(boat.price || boat.other_price, { from: true, showLabel: false })}</div>
</div></article>`;
}

/** `photos` is [{ url, caption, is_cover }]. Links open in the lightbox from ui.js. */
export function gallery(photos, { boatName = 'the boat' } = {}) {
  if (!photos?.length) return '';
  const coverIndex = Math.max(0, photos.findIndex(photo => photo.is_cover));
  const ordered = [photos[coverIndex], ...photos.filter((_, i) => i !== coverIndex)];
  return html`<ul class="gallery">${ordered.map((photo, i) => {
    const alt = photo.caption || `Photo ${i + 1} of ${boatName}`;
    return html`<li class="gallery__item${i === 0 && ordered.length > 2 ? ' gallery__item--cover' : ''}"><a href="${photo.url}" data-lightbox data-caption="${alt}"><img src="${photo.url}" alt="${alt}" loading="lazy"></a></li>`;
  })}</ul>`;
}

/* ---------- Page furniture ---------- */
export function pageHeader({ eyebrow, title, lede, actions } = {}) {
  return html`<header class="page-header">${eyebrow ? html`<p class="eyebrow">${eyebrow}</p>` : ''}<h1>${title}</h1>${lede ? html`<p class="lede">${lede}</p>` : ''}${actions ? html`<div class="page-header__actions">${actions}</div>` : ''}</header>`;
}

/** items: [{ href, label }]. The last one is the current page. */
export function breadcrumbs(items) {
  return html`<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>${items.map((item, i) =>
    i === items.length - 1
      ? html`<li aria-current="page">${item.label}</li>`
      : html`<li><a href="${item.href}">${item.label}</a></li>`)}</ol></nav>`;
}

export function alertBox({ tone = 'info', title, message, actions, role } = {}) {
  const liveRole = role ?? (tone === 'danger' ? 'alert' : null);
  return html`<div class="alert alert--${tone}"${attributes({ role: liveRole })}><div class="alert__content">${title ? html`<strong class="alert__title">${title}</strong>` : ''}${message ? html`<p>${message}</p>` : ''}</div>${actions ? html`<div class="btn-row">${actions}</div>` : ''}</div>`;
}

export function emptyState({ title, message, actions, headingLevel = 2, art = true } = {}) {
  return html`<div class="empty-state">${art ? html`<img class="empty-state__art" src="/img/empty-boat.svg" alt="" width="240" height="150">` : ''}${heading(headingLevel, 'empty-state__title', title)}${message ? html`<p>${message}</p>` : ''}${actions ? html`<div class="btn-row">${actions}</div>` : ''}</div>`;
}

export function loading(label = 'Loading') {
  return html`<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>${label}…</span></div>`;
}

/** href is a function: page number -> URL. Renders nothing for a single page. */
export function pagination({ page = 1, pages = 1, href, label = 'Pages' } = {}) {
  if (!(pages > 1)) return '';
  const current = Math.min(Math.max(1, page), pages);
  const shown = [...new Set([1, current - 1, current, current + 1, pages])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  const items = [];
  shown.forEach((n, i) => {
    if (i && n - shown[i - 1] > 1) items.push(html`<li class="pagination__gap" aria-hidden="true">…</li>`);
    items.push(html`<li><a class="pagination__link" href="${href(n)}"${attributes({ 'aria-current': n === current ? 'page' : null })}><span class="visually-hidden">Page </span>${n}</a></li>`);
  });
  const step = (n, text, rel) => (n >= 1 && n <= pages
    ? html`<li><a class="pagination__link" href="${href(n)}" rel="${rel}">${text}</a></li>`
    : html`<li><span class="pagination__link" aria-disabled="true">${text}</span></li>`);
  return html`<nav class="pagination" aria-label="${label}"><ul>${step(current - 1, 'Previous', 'prev')}${items}${step(current + 1, 'Next', 'next')}</ul></nav>`;
}

/** Wrap several in <ul class="stats">. */
export function statTile({ label, value, hint, href } = {}) {
  return html`<li class="stat"><span class="stat__value">${value}</span><span class="stat__label">${href ? html`<a class="stat__link" href="${href}">${label}</a>` : label}</span>${hint ? html`<span class="stat__hint">${hint}</span>` : ''}</li>`;
}

/**
 * columns: [{ key, label, numeric, hideLabel }]. rows: objects holding those keys (text or html``).
 * Stacks into cards on phones. The first column is the row heading.
 */
export function dataTable({ caption, columns, rows, empty } = {}) {
  if (!rows?.length) return empty ?? emptyState({ title: 'Nothing here yet', art: false });
  const numeric = column => (column.numeric ? raw(' class="is-num"') : '');
  return html`<div class="table-wrap"><table class="table table--stack" role="table">${caption ? html`<caption>${caption}</caption>` : ''}
<thead role="rowgroup"><tr role="row">${columns.map(c => html`<th scope="col" role="columnheader"${numeric(c)}>${c.hideLabel ? html`<span class="visually-hidden">${c.label}</span>` : c.label}</th>`)}</tr></thead>
<tbody role="rowgroup">${rows.map(row => html`<tr role="row">${columns.map((c, i) => {
    const tag = raw(i === 0 ? 'th' : 'td');
    return html`<${tag} role="${i === 0 ? 'rowheader' : 'cell'}"${i === 0 ? raw(' scope="row"') : ''}${numeric(c)}${attributes({ 'data-label': c.hideLabel ? null : c.label })}><span>${row[c.key]}</span></${tag}>`;
  })}</tr>`)}</tbody></table></div>`;
}

/** Tabs that are links to server pages. items: [{ href, label, current, count }] */
export function linkTabs({ label = 'Sections', items }) {
  return html`<nav class="tabs" aria-label="${label}">${items.map(item => html`<a class="tabs__tab" href="${item.href}"${attributes({ 'aria-current': item.current ? 'page' : null })}>${item.label}${item.count === undefined ? '' : html` <span class="tabs__count">${item.count}</span>`}</a>`)}</nav>`;
}

/** In-page tabs run by ui.js. items: [{ id, label, content, count }]. Set hash to keep the tab after reload. */
export function tabs({ label = 'Sections', items, hash = false }) {
  return html`<div data-tabs${hash ? raw(' data-tabs-hash') : ''}><div class="tabs" role="tablist" aria-label="${label}">${items.map((item, i) => html`<button class="tabs__tab" type="button" role="tab" id="tab-${item.id}" aria-controls="${item.id}" aria-selected="${i === 0 ? 'true' : 'false'}">${item.label}${item.count === undefined ? '' : html` <span class="tabs__count">${item.count}</span>`}</button>`)}</div>
${items.map(item => html`<div role="tabpanel" id="${item.id}" aria-labelledby="tab-${item.id}" tabindex="0">${item.content}</div>`)}</div>`;
}

/* ---------- Forms ---------- */
const optionList = options => options.map(option => (typeof option === 'object' ? option : { value: option, label: option }));

/**
 * A labelled control with help and error slots. type: any input type, 'textarea' or 'select'.
 * options (select): [{ value, label }] or strings. prefix: e.g. '৳'. attrs: extra attributes.
 */
export function field({ name, label, type = 'text', value = '', help, error, required = false, optional = false, id = `f-${name}`, options = [], rows = 4, prefix, wide = false, attrs = {} }) {
  const describedBy = [help ? `${id}-help` : '', `${id}-error`].filter(Boolean).join(' ');
  const common = attributes({ id, name, required, 'aria-describedby': describedBy, 'aria-invalid': error ? 'true' : null, ...attrs });
  let control;
  if (type === 'textarea') {
    control = html`<textarea class="textarea" rows="${rows}"${common}>
${value}</textarea>`;
  } else if (type === 'select') {
    control = html`<select class="select"${common}>${optionList(options).map(o => html`<option value="${o.value}"${String(o.value) === String(value ?? '') ? raw(' selected') : ''}>${o.label}</option>`)}</select>`;
  } else {
    control = html`<input class="input" type="${type}" value="${value}"${common}>`;
  }
  if (prefix) control = html`<div class="input-affix"><span class="input-affix__prefix" aria-hidden="true">${prefix}</span>${control}</div>`;
  return html`<div class="field${wide ? ' field--wide' : ''}${error ? ' is-invalid' : ''}"><label class="field__label" for="${id}">${label}${optional ? html` <span class="field__optional">(optional)</span>` : ''}</label>${help ? html`<p class="field__help" id="${id}-help">${help}</p>` : ''}${control}<p class="field__error" id="${id}-error"${error ? '' : raw(' hidden')}>${error}</p></div>`;
}

/** Leave value out for a yes/no box; give a value when several boxes share a name. */
export function checkbox({ name, label, value, checked = false, help, type = 'checkbox', attrs = {} }) {
  return html`<label class="check"><input type="${type}"${attributes({ name, value, checked, ...attrs })}><span>${label}${help ? html`<span class="check__help">${help}</span>` : ''}</span></label>`;
}

/** options: [{ value, label, help }] or strings. selected: array of values (or one value for radios). */
export function checkGroup({ legend, name, options, selected = [], help, type = 'checkbox', wide = true }) {
  const chosen = new Set([selected].flat().map(String));
  return html`<fieldset class="field${wide ? ' field--wide' : ''}"><legend class="fieldset__legend">${legend}</legend>${help ? html`<p class="field__help">${help}</p>` : ''}<div class="check-group">${optionList(options).map(o => checkbox({ name, type, value: o.value, label: o.label, help: o.help, checked: chosen.has(String(o.value)) }))}</div><p class="field__error" hidden></p></fieldset>`;
}

/* ---------- Contacting an operator ---------- */
/** Passing slug makes ui.js count the tap. Returns '' when there is no number. */
export function callButton({ phone, slug, label = 'Call', block = false } = {}) {
  if (!phone) return '';
  return html`<a class="btn btn--call${block ? ' btn--block' : ''}" href="tel:${phone}"${attributes({ 'data-contact': slug ? 'call' : null, 'data-slug': slug })}>${label}</a>`;
}

export function whatsappButton({ whatsapp, boatName, slug, message, label = 'WhatsApp', block = false } = {}) {
  if (!whatsapp) return '';
  const text = message ?? (boatName ? `Hello, I saw ${boatName} on HaorBoard and would like to ask about a trip.` : '');
  return html`<a class="btn btn--whatsapp${block ? ' btn--block' : ''}" href="${whatsappUrl(whatsapp, text)}" target="_blank" rel="noopener noreferrer"${attributes({ 'data-contact': slug ? 'whatsapp' : null, 'data-slug': slug })}>${label}<span class="visually-hidden"> (opens in a new tab)</span></a>`;
}

// Only public listings count taps, so an operator previewing a draft records nothing.
const countedSlug = boat => (!boat.listing_status || boat.listing_status === 'published' ? boat.slug : undefined);

/** Call and WhatsApp buttons for a BoatDetail, with the number written out. */
export function contactActions(boat) {
  const { phone, whatsapp } = boat.contact || {};
  if (!phone && !whatsapp) {
    return alertBox({
      message: boat.is_demo
        ? 'This is a demonstration listing, so there is no operator to contact.'
        : 'This operator has not added a contact number yet.'
    });
  }
  const slug = countedSlug(boat);
  return html`<div class="contact-actions">${callButton({ phone, slug, label: 'Call the operator', block: true })}${whatsappButton({ whatsapp, boatName: boat.name, slug, label: 'Message on WhatsApp', block: true })}${phone ? html`<p class="contact-actions__number">${formatPhone(phone)}</p>` : ''}</div>`;
}

/** Fixed bottom bar on phones and tablets. Place once on a boat page. */
export function contactBar(boat, { price } = {}) {
  const { phone, whatsapp } = boat.contact || {};
  if (!phone && !whatsapp) return '';
  const slug = countedSlug(boat);
  return html`<aside class="contact-bar" aria-label="Contact the operator"><div class="contact-bar__inner">${price ? html`<p class="contact-bar__price">${priceTag(price, { from: true, showLabel: false })}</p>` : ''}${callButton({ phone, slug })}${whatsappButton({ whatsapp, boatName: boat.name, slug })}</div></aside>`;
}
