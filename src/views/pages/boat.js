// One boat, as travellers see it. The operator preview is this same page with inert contact buttons.
// Amounts always carry their unit and are never added up, converted or compared across units.
import { html } from '../html.js';
import { layout } from '../layout.js';
import {
  STATUS_LABELS, alertBox, badge, breadcrumbs, callButton, chipList, demoBadge, durationText, field, formatBDT,
  formatDate, formatPhone, gallery, photoPlaceholder, priceTag, safeUrl, whatsappButton
} from '../components.js';
import { boatMeta } from '../seo.js';
import { BASES } from '../../domain/pricing.js';
import { today } from '../../util.js';
import { whatsappMessage } from '../../../public/js/public/message.js';

const MEAL_PLANS = { full: 'All main meals', partial: 'Some meals', none: 'No meals', unspecified: 'Ask the operator' };
const DATES_SHOWN = 6;

const count = (n, noun) => `${n} ${n === 1 ? noun : `${noun}s`}`;
const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);

const section = (id, title, content) =>
  html`<section class="pub-section" id="${id}" aria-labelledby="${id}-title"><h2 id="${id}-title">${title}</h2>${content}</section>`;
const block = (title, content) => (content ? html`<div><h4>${title}</h4>${content}</div>` : '');
const paragraph = text => (text ? html`<p class="pre-line">${text}</p>` : '');
const note = text => html`<p class="muted">${text}</p>`;

function facts(entries) {
  const shown = entries.filter(([, value]) => value);
  return shown.length
    ? html`<dl class="facts">${shown.map(([term, value]) => html`<div><dt>${term}</dt><dd>${value}</dd></div>`)}</dl>`
    : '';
}

/** Operator free text, one list item per line. */
function lineList(text, className = '') {
  const items = String(text || '').split('\n').map(line => line.trim()).filter(Boolean);
  return items.length ? html`<ul class="check-list ${className}">${items.map(item => html`<li>${item}</li>`)}</ul>` : '';
}

/** Cover first. The shared gallery suits three or more photographs; one or two get a wider layout. */
function photoBlock(photos, name, modifier = '') {
  if (!photos.length) return '';
  if (photos.length > 2) return gallery(photos, { boatName: name });
  const ordered = [...photos].sort((a, b) => Number(b.is_cover) - Number(a.is_cover));
  return html`<div class="pub-photos${modifier}" data-lightbox-group>${ordered.map((photo, i) => {
    const alt = photo.caption || `Photo ${i + 1} of ${name}`;
    return html`<a href="${photo.url}" data-lightbox data-caption="${alt}"><img src="${photo.url}" alt="${alt}"></a>`;
  })}</div>`;
}

/* ---------- Prices ---------- */

/** Every price on the boat with a few words saying what it is for. */
function allPrices(boat) {
  const tripName = id => boat.trips.find(trip => trip.id === id)?.name;
  return [
    ...boat.rooms.flatMap(room => room.prices.map(price =>
      ({ price, what: [room.name, tripName(price.trip_id)].filter(Boolean).join(' · ') }))),
    ...boat.trips.flatMap(trip => trip.prices.map(price => ({ price, what: trip.name }))),
    ...boat.prices.map(price => ({ price, what: 'General price for this boat' }))
  ];
}

const priceRows = rows => html`<ul class="price-list">${rows.map(({ price, what }) =>
  html`<li><span>${what}</span>${priceTag(price)}</li>`)}</ul>`;

/** The lowest undated price within one unit, taking the first unit in the order of BASES. */
function headlinePrice(entries) {
  const prices = entries.map(entry => entry.price)
    .filter(price => !price.valid_date && price.basis !== 'custom')
    .sort((a, b) => BASES.indexOf(a.basis) - BASES.indexOf(b.basis));
  if (!prices.length) return null;
  return prices.filter(price => price.unit === prices[0].unit)
    .reduce((lowest, price) => (price.amount < lowest.amount ? price : lowest));
}

function priceSummary(entries) {
  if (!entries.length) return html`<p>${priceTag(null)}</p>`;
  const units = new Map();
  for (const entry of [...entries].sort((a, b) => BASES.indexOf(a.price.basis) - BASES.indexOf(b.price.basis))) {
    if (!units.has(entry.price.unit)) units.set(entry.price.unit, []);
    units.get(entry.price.unit).push(entry);
  }
  return html`${note('Each price is shown with its unit. Prices in different units do not compare, so ask the operator for the total for your group.')}
${[...units].map(([unit, rows]) => html`<div class="panel panel--flat"><h3 class="panel__title">${capitalize(unit)}</h3>${priceRows(rows)}</div>`)}`;
}

/** Only when one per-person price applies to one room is there a sum worth showing. */
function exampleCalculation(room) {
  const [price] = room.prices;
  if (room.prices.length !== 1 || price.basis !== 'person' || price.valid_date || price.guests_included || room.capacity < 2) {
    return '';
  }
  return html`<p class="pub-example small"><strong>Example calculation:</strong> a room for ${room.capacity} guests at ${formatBDT(price.amount)} per person = ${formatBDT(price.amount * room.capacity)}. Ask the operator for the actual total.</p>`;
}

/* ---------- Sections ---------- */

function aboutSection(boat) {
  const highlights = lineList(boat.highlights.join('\n'), 'check-list--columns');
  return section('about', 'About this boat', boat.description || highlights
    ? html`${paragraph(boat.description)}${highlights}`
    : note('The operator has not written a description yet.'));
}

function detailsSection(boat) {
  const specs = facts([
    ['Guests', boat.total_capacity ? `Up to ${boat.total_capacity}` : ''],
    ['Rooms', boat.room_count],
    ['Decks', boat.decks],
    ['Category', boat.category?.name],
    ['Location', boat.location]
  ]);
  const notes = [['Bathrooms', boat.bathroom_info], ['Dining', boat.dining_info]].filter(([, value]) => value);
  return section('details', 'Boat details', html`<div class="stack">${specs}
${notes.length ? html`<dl class="dl">${notes.map(([term, value]) => html`<dt>${term}</dt><dd class="pre-line">${value}</dd>`)}</dl>` : ''}
<div><h3>Facilities</h3>${boat.facilities.length
    ? html`<ul class="check-list check-list--columns">${boat.facilities.map(facility => html`<li>${facility.name}</li>`)}</ul>`
    : note('No facilities are listed. Ask the operator about anything you need.')}</div></div>`);
}

function roomsSection(boat) {
  const tripName = id => boat.trips.find(trip => trip.id === id)?.name;
  return section('rooms', 'Rooms', boat.rooms.length
    ? html`<div class="stack">${boat.rooms.map(room => html`<article class="panel stack">
<h3>${room.name}</h3>
${photoBlock(room.photos, `${room.name} on ${boat.name}`, ' pub-photos--room')}
${facts([
      ['Guests per room', room.capacity],
      ['Rooms of this type', room.quantity],
      ['Beds', room.bed_type],
      ['Air conditioning', room.has_ac ? 'AC' : 'No AC'],
      ['Bathroom', room.attached_bathroom ? 'Attached' : 'Not attached']
    ])}
${paragraph(room.description)}
${chipList(room.features)}
<div><h4>Room prices</h4>${room.prices.length
      ? priceRows(room.prices.map(price => ({ price, what: tripName(price.trip_id) || 'Room price' })))
      : html`<p>${priceTag(null, { emptyText: 'No separate price for this room. See the price summary, or ask the operator' })}</p>`}
${exampleCalculation(room)}</div>
</article>`)}</div>`
    : note('The operator has not added room details yet. Ask about cabins and sleeping arrangements.'));
}

function tripCard(boat, trip) {
  const prices = [
    ...trip.prices.map(price => ({ price, what: 'Trip price' })),
    ...boat.rooms.flatMap(room => room.prices.filter(price => price.trip_id === trip.id)
      .map(price => ({ price, what: room.name })))
  ];
  return html`<article class="panel stack">
<h3>${trip.name}</h3>
${facts([
    ['Length', durationText({ days: trip.days, nights: trip.nights, type: trip.duration_type })],
    ['Boarding point', trip.boarding_point || 'Ask the operator'],
    ['Meals', MEAL_PLANS[trip.meal_plan] ?? MEAL_PLANS.unspecified]
  ])}
${block('Destinations', chipList(trip.destinations))}
${block('Itinerary', paragraph(trip.itinerary))}
${block('About the meals', paragraph(trip.meals_note))}
${block('Activities', paragraph(trip.activities))}
${block('Included', lineList(trip.inclusions))}
${block('Not included', lineList(trip.exclusions, 'check-list--excluded'))}
${block('Extra charges', paragraph(trip.extra_charges))}
<div><h4>Prices for this trip</h4>${prices.length
    ? priceRows(prices)
    : note('No price is listed for this trip on its own. See the price summary, or ask the operator.')}</div>
</article>`;
}

const tripsSection = boat => section('trips', 'Trips', boat.trips.length
  ? html`<div class="stack">${boat.trips.map(trip => tripCard(boat, trip))}</div>`
  : note('No trip plans are listed yet. Ask the operator about routes, meals and timing.'));

function datesSection(boat) {
  const item = schedule => {
    const trip = boat.trips.find(entry => entry.id === schedule.trip_id);
    return html`<li><span class="date-list__date">${formatDate(schedule.departure_date)}</span>
${trip ? html`<span class="strong">${trip.name}</span><br>` : ''}
${schedule.return_date && schedule.return_date !== schedule.departure_date ? html`Returns ${formatDate(schedule.return_date)}<br>` : ''}
${schedule.departure_info}${schedule.notes ? html`<br><span class="muted pre-line">${schedule.notes}</span>` : ''}</li>`;
  };
  const later = boat.schedules.slice(DATES_SHOWN);
  return section('dates', 'Advertised departures', boat.schedules.length
    ? html`${note('Dates published by the operator. They do not show whether there is space, so ask before you plan around one.')}
<ul class="date-list">${boat.schedules.slice(0, DATES_SHOWN).map(item)}</ul>
${later.length ? html`<details class="disclosure"><summary>Show ${count(later.length, 'later date')}</summary><div class="disclosure__body"><ul class="date-list">${later.map(item)}</ul></div></details>` : ''}`
    : note('No departure dates are advertised. Ask the operator which dates they have in mind.'));
}

function policiesSection(boat) {
  const policies = [
    ['Children', boat.child_policy],
    ['Extra guests', boat.extra_guest_policy],
    ['Cancellation', boat.cancellation_policy]
  ].filter(([, text]) => text);
  return section('policies', 'Policies', policies.length
    ? html`<div>${policies.map(([title, text]) => html`<details class="disclosure"><summary>${title}</summary><div class="disclosure__body">${paragraph(text)}</div></details>`)}</div>`
    : note('The operator has not published any policies. Ask about children, extra guests and cancellation before you travel.'));
}

function operatorSection(boat) {
  const { operator } = boat;
  const source = safeUrl(boat.source_url);
  return section('operator', 'Operator', html`<p class="strong mb-sm">${operator.business_name}</p>
${operator.operating_location ? note(`Operates from ${operator.operating_location}`) : ''}
${paragraph(operator.description)}
${source ? html`<p><a href="${source}" target="_blank" rel="nofollow noopener noreferrer">Public source for this listing<span class="visually-hidden"> (opens in a new tab)</span></a></p>` : ''}
<p class="small muted">Details come from the operator. Listing last updated ${formatDate(today(new Date(boat.updated_at)))}.</p>`);
}

/* ---------- Contact ---------- */

const inertButton = (kind, label, wide) =>
  html`<span class="btn btn--${kind}${wide ? ' btn--block' : ''}" aria-disabled="true">${label}</span>`;

/** Call and WhatsApp for whichever numbers exist. Previews get look-alikes that do nothing. */
function contactButtons(boat, { preview, block: wide, call, chat }) {
  const { phone, whatsapp } = boat.contact;
  if (preview) return html`${phone ? inertButton('call', call, wide) : ''}${whatsapp ? inertButton('whatsapp', chat, wide) : ''}`;
  const slug = boat.listing_status === 'published' ? boat.slug : undefined;
  return html`${callButton({ phone, slug, label: call, block: wide })}${whatsappButton({
    whatsapp, slug, label: chat, block: wide, message: whatsappMessage({ boat: boat.name })
  })}`;
}

function whatsappForm(boat) {
  // Hidden until the script can use it; without it the link keeps its [placeholders].
  return html`<form class="pub-wa stack stack--sm" data-pub-wa data-boat="${boat.name}" novalidate hidden>
<p class="small muted mb-0">Add your group and date to the WhatsApp message (optional).</p>
${field({ name: 'guests', label: 'Number of guests', type: 'number', id: 'pub-wa-guests', attrs: { min: 1, max: 1000, inputmode: 'numeric' } })}
${field({ name: 'date', label: 'Date you are considering', type: 'date', id: 'pub-wa-date', attrs: { min: today() } })}
</form>`;
}

function contactPanel(boat, { preview, price }) {
  const { phone, whatsapp } = boat.contact;
  let body;
  if (!phone && !whatsapp) {
    let message = 'This operator has not added a contact number yet.';
    if (boat.is_demo) message = 'This is a demonstration listing, so there is no operator to contact.';
    else if (preview) message = 'There is no contact number yet. Add one in the operator profile so travellers can get in touch.';
    body = alertBox({ message });
  } else {
    body = html`<div class="contact-actions">${contactButtons(boat, { preview, block: true, call: 'Call the operator', chat: 'Message on WhatsApp' })}
<p class="contact-actions__number">${phone ? formatPhone(phone) : `WhatsApp ${formatPhone(`+${whatsapp}`)}`}</p></div>
${preview ? html`<p class="small muted">These buttons do nothing in the preview.</p>` : ''}
${whatsapp && !preview ? whatsappForm(boat) : ''}`;
  }
  return html`<aside class="pub-aside" aria-labelledby="contact-title"><div class="panel split__sticky pub-contact stack" id="contact">
<h2 class="panel__title" id="contact-title">Contact the operator</h2>
${price ? html`<p>${priceTag(price, { from: true, showLabel: false })}</p>` : ''}
${body}
<p class="small muted">Contacting the operator is not a booking, and nothing is paid on HaorBoard. Agree the date, price and terms with the operator directly.</p>
</div></aside>`;
}

function mobileBar(boat, { preview, price }) {
  const { phone, whatsapp } = boat.contact;
  if (!phone && !whatsapp) return '';
  return html`<aside class="contact-bar" aria-label="Quick contact"><div class="contact-bar__inner">
${price ? html`<p class="contact-bar__price">${priceTag(price, { from: true, showLabel: false })}</p>` : ''}
${contactButtons(boat, { preview, block: false, call: 'Call', chat: 'WhatsApp' })}
</div></aside>`;
}

/* ---------- Page ---------- */

function previewBanner(boat, user) {
  const dashboard = user?.role === 'admin' ? '/admin' : '/operator';
  return html`<div class="container mt-sm">${alertBox({
    tone: 'warning',
    title: 'Preview',
    message: `Only you and HaorBoard administrators can see this page. Listing status: ${STATUS_LABELS[boat.listing_status] ?? boat.listing_status}.`,
    actions: html`<a class="btn btn--secondary btn--sm" href="${dashboard}">Back to dashboard</a>`
  })}</div>`;
}

const JUMPS = [['about', 'About'], ['rooms', 'Rooms'], ['trips', 'Trips'], ['prices', 'Prices'], ['dates', 'Departures'], ['contact', 'Contact']];

export function boatPage(boat, { baseUrl, user, preview = false }) {
  const entries = allPrices(boat);
  const price = headlinePrice(entries);
  const eyebrow = [boat.category?.name, boat.location].filter(Boolean).join(' · ');
  const meta = preview ? { title: `Preview: ${boat.name}`, noindex: true } : boatMeta(boat, baseUrl);

  return layout({
    ...meta,
    user,
    active: 'boats',
    styles: ['/css/public.css'],
    scripts: ['/js/public/boat.js'],
    body: html`${preview ? previewBanner(boat, user) : ''}
${boat.is_demo ? html`<div class="demo-notice mt-sm"><div class="container"><p><strong>Demonstration listing.</strong> HaorBoard made it to show how a listing looks. Rooms, prices and dates are illustrative, and there is no operator to contact.</p></div></div>` : ''}
<div class="container">
${breadcrumbs([{ href: '/', label: 'Home' }, { href: '/boats', label: 'Boats' }, { label: boat.name }])}
<header class="pub-head">
${eyebrow ? html`<p class="eyebrow">${eyebrow}</p>` : ''}
<h1>${boat.name}</h1>
${boat.tagline ? html`<p class="lede">${boat.tagline}</p>` : ''}
${boat.is_demo || boat.featured ? html`<div class="cluster">${boat.is_demo ? demoBadge() : ''}${boat.featured ? badge('Featured', 'featured') : ''}</div>` : ''}
</header>
${boat.photos.length
    ? photoBlock(boat.photos, boat.name)
    : html`<div class="pub-cover">${photoPlaceholder(boat.theme)}</div>`}
<nav class="pub-jump cluster mt-md" aria-label="On this page">${JUMPS.map(([id, label]) => html`<a class="btn btn--secondary btn--sm" href="#${id}">${label}</a>`)}</nav>
<div class="split split--aside-right mt-md">
<div class="stack stack--lg">
${aboutSection(boat)}
${detailsSection(boat)}
${roomsSection(boat)}
${tripsSection(boat)}
${section('prices', 'Price summary', html`<div class="stack">${priceSummary(entries)}</div>`)}
${datesSection(boat)}
${policiesSection(boat)}
${operatorSection(boat)}
</div>
${contactPanel(boat, { preview, price })}
</div></div>
${mobileBar(boat, { preview, price })}`
  });
}
