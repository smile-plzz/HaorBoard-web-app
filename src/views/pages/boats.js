// Catalogue: a plain GET form, so every filter works without JavaScript.
import { html, raw } from '../html.js';
import { layout } from '../layout.js';
import { checkGroup, emptyState, field, formatBDT, formatDate, pageHeader, pagination, removableChip, alertBox }
  from '../components.js';
import { catalogMeta } from '../seo.js';
import { boatGrid } from '../boat-card.js';
import { today } from '../../util.js';

// The label doubles as the unit of the price limits. public/js/public/search.js shows it in lower case.
const BASIS_LABELS = {
  person: 'Per person', room: 'Per room', boat: 'Whole boat, per trip',
  night: 'Per night', package: 'Per trip package', custom: 'Operator’s own unit'
};
const DURATIONS = { day: 'Day trip', overnight: 'Overnight', multi: 'Two nights or more' };
const MEALS = { full: 'All main meals', partial: 'Some meals', any: 'Some or all meals' };
const AC = { yes: 'AC rooms', no: 'No AC rooms' };
const SORTS = {
  recommended: 'Suggested', price_asc: 'Price: low to high', price_desc: 'Price: high to low',
  capacity: 'Most guests', newest: 'Newest'
};
const DEFAULTS = { basis: 'person', sort: 'recommended', page: 1 };

const unitOf = basis => BASIS_LABELS[basis].toLowerCase();
const nameOf = (list, slug) => list.find(item => item.slug === slug)?.name;
const choices = (map, first) => [{ value: '', label: first }, ...Object.entries(map).map(([value, label]) => ({ value, label }))];
const boatsCount = n => `${n} ${n === 1 ? 'boat' : 'boats'}`;

/** Drops slugs that name nothing, so the form and chips show only filters that are applied. */
export function knownFilters(filters, meta) {
  const known = (list, slug) => (nameOf(list, slug) ? slug : '');
  return {
    ...filters,
    category: known(meta.categories, filters.category),
    destination: known(meta.destinations, filters.destination),
    facility: filters.facility.filter(slug => nameOf(meta.facilities, slug))
  };
}

/** The catalogue address for these filters. Changing a filter goes back to page 1. */
function boatsUrl(filters, changes = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, page: 1, ...changes })) {
    if (Array.isArray(value)) value.forEach(item => params.append(key, item));
    else if (value !== '' && value !== DEFAULTS[key]) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/boats?${query}` : '/boats';
}

function activeFilters(filters, meta) {
  const chips = [];
  const add = (label, changes) => chips.push({ label, href: boatsUrl(filters, changes) });
  const unit = unitOf(filters.basis);
  if (filters.q) add(`Search: ${filters.q}`, { q: '' });
  if (filters.price_min !== '') add(`At least ${formatBDT(filters.price_min)} ${unit}`, { price_min: '' });
  if (filters.price_max !== '') add(`At most ${formatBDT(filters.price_max)} ${unit}`, { price_max: '' });
  if (filters.guests) add(`Guests: ${filters.guests}`, { guests: '' });
  if (filters.room_capacity) add(`One room for ${filters.room_capacity} or more`, { room_capacity: '' });
  if (filters.date) add(`Departing ${formatDate(filters.date)}`, { date: '' });
  if (filters.duration) add(DURATIONS[filters.duration], { duration: '' });
  if (filters.destination) add(nameOf(meta.destinations, filters.destination), { destination: '' });
  if (filters.meals) add(MEALS[filters.meals], { meals: '' });
  if (filters.category) add(`Category: ${nameOf(meta.categories, filters.category)}`, { category: '' });
  if (filters.ac) add(AC[filters.ac], { ac: '' });
  for (const slug of filters.facility) {
    add(nameOf(meta.facilities, slug), { facility: filters.facility.filter(other => other !== slug) });
  }
  return chips;
}

function filterPanel(filters, meta, count) {
  const unit = unitOf(filters.basis);
  // "custom" mixes units chosen by operators, so it is offered only when the address already asks for it.
  const bases = Object.entries(BASIS_LABELS)
    .filter(([value]) => value !== 'custom' || filters.basis === 'custom')
    .map(([value, label]) => ({ value, label }));
  const money = (name, label) => field({
    name, type: 'number', prefix: '৳', value: filters[name],
    label: html`${label} <span class="visually-hidden">price in taka</span>`,
    attrs: { min: 0, inputmode: 'numeric' }
  });
  const number = (name, label, max) => field({
    name, label, type: 'number', value: filters[name], attrs: { min: 1, max, inputmode: 'numeric' }
  });
  const select = (name, label, options) => field({ name, label, type: 'select', value: filters[name], options });

  return html`<aside class="filters" aria-label="Filter boats">
<button class="btn btn--secondary btn--block filters__toggle" type="button" aria-expanded="false" aria-controls="filters-body" data-toggle>Filters${count ? html` <span class="filters__count">${count}<span class="visually-hidden"> applied</span></span>` : ''}</button>
<form class="filters__body" id="filters-body" method="get" action="/boats" novalidate data-pub-search>
<div class="filters__group">
${field({ name: 'q', label: 'Search', type: 'search', value: filters.q, attrs: { maxlength: 80, placeholder: 'Boat, place or operator' } })}
${number('guests', 'Guests in your group', 1000)}
${number('room_capacity', 'Guests in one room', 100)}
</div>
<div class="filters__group">
<fieldset class="field"><legend class="fieldset__legend">Price</legend><div class="stack stack--sm">
${select('basis', 'Price basis', bases)}
<div class="field-pair">${money('price_min', 'Lowest')}${money('price_max', 'Highest')}</div>
<p class="field__help">Price limits and price sorting use prices <strong data-pub-unit>${unit}</strong>. Other units are not converted.</p>
</div></fieldset>
</div>
<div class="filters__group">
${field({ name: 'date', label: 'Advertised departure date', type: 'date', value: filters.date, attrs: { min: today() } })}
${select('duration', 'Trip length', choices(DURATIONS, 'Any length'))}
${select('destination', 'Destination', [{ value: '', label: 'Anywhere' }, ...meta.destinations.map(d => ({ value: d.slug, label: d.name }))])}
${select('meals', 'Meals', choices(MEALS, 'No preference'))}
</div>
<div class="filters__group">
${select('category', 'Category', [{ value: '', label: 'Any category' }, ...meta.categories.map(c => ({ value: c.slug, label: c.name }))])}
${select('ac', 'Air conditioning', choices(AC, 'No preference'))}
<details class="disclosure pub-facilities mt-sm"${filters.facility.length ? raw(' open') : ''}><summary>Facilities</summary><div class="disclosure__body">
${checkGroup({ legend: 'The boat must have all of these', name: 'facility',
    options: meta.facilities.map(f => ({ value: f.slug, label: f.name })), selected: filters.facility })}
</div></details>
</div>
<div class="filters__actions"><button class="btn btn--primary" type="submit">Show boats</button><a class="btn btn--quiet" href="/boats">Clear filters</a></div>
</form>
</aside>`;
}

function excludedNotice(filters, result) {
  const n = result.excluded_by_basis;
  if (!n) return '';
  return alertBox({
    message: `${boatsCount(n)} ${n === 1 ? 'matches' : 'match'} your other filters but ${n === 1 ? 'publishes' : 'publish'} no price ${filters.basis === 'custom' ? 'in this unit' : unitOf(filters.basis)}, so ${n === 1 ? 'it is' : 'they are'} hidden while a price limit is set. Prices in different units are never compared.`,
    actions: html`<a class="btn btn--secondary btn--sm" href="${boatsUrl(filters, { price_min: '', price_max: '' })}">Remove price limits</a>`
  });
}

function results(filters, result, chips) {
  if (result.items.length) return boatGrid(result.items);
  if (result.total) {
    return emptyState({
      title: 'Nothing on this page', headingLevel: 3,
      actions: html`<a class="btn btn--primary" href="${boatsUrl(filters)}">Go to the first page</a>`
    });
  }
  const crossed = filters.price_min !== '' && filters.price_max !== '' && filters.price_min > filters.price_max;
  return chips.length
    ? emptyState({
      title: 'No boats match these filters', headingLevel: 3,
      message: crossed ? 'The lowest price is higher than the highest price.' : 'Try removing a filter or two.',
      actions: html`<a class="btn btn--primary" href="/boats">Clear filters</a>`
    })
    : emptyState({
      title: 'No boats listed yet', headingLevel: 3, message: 'Please check back soon.',
      actions: html`<a class="btn btn--accent" href="/list-your-boat">List your boat</a>`
    });
}

export function boatsPage({ filters, result, meta, baseUrl, user }) {
  const chips = activeFilters(filters, meta);
  const byPrice = filters.sort.startsWith('price_');
  const count = result.total ? boatsCount(result.total) : 'No boats';

  return layout({
    ...catalogMeta(baseUrl, filters),
    user,
    active: 'boats',
    styles: ['/css/public.css'],
    scripts: ['/js/public/search.js'],
    body: html`<div class="container">
${pageHeader({ eyebrow: 'Sunamganj', title: 'Houseboats on the haor', lede: 'Compare boats, then call or WhatsApp the operator.' })}
<div class="split">
${filterPanel(filters, meta, chips.length)}
<div class="stack">
<div class="cluster cluster--between pub-bar">
<h2 class="pub-count mb-0">${count}</h2>
<div class="pub-sort">
${field({ name: 'sort', label: 'Sort by', type: 'select', id: 'pub-sort', value: filters.sort,
      options: Object.entries(SORTS).map(([value, label]) => ({ value, label })),
      attrs: { form: 'filters-body', 'data-autosubmit': true } })}
<button class="btn btn--secondary" type="submit" form="filters-body" data-pub-sort-button>Sort</button>
</div></div>
${byPrice ? html`<p class="muted small">Sorted by prices ${unitOf(filters.basis)}. Boats without one come last.</p>` : ''}
${chips.length ? html`<div class="cluster" aria-label="Applied filters" role="group">${chips.map(chip => removableChip(chip.label, chip.href))}<a class="btn btn--quiet btn--sm" href="/boats">Clear filters</a></div>` : ''}
${excludedNotice(filters, result)}
${results(filters, result, chips)}
${pagination({ page: result.page, pages: result.pages, href: n => boatsUrl(filters, { page: n }) })}
</div></div></div>`
  });
}
