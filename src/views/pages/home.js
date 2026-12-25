// Home page: search, featured boats and ways into the filtered catalogue.
import { html } from '../html.js';
import { layout } from '../layout.js';
import { emptyState, field, formatBDT } from '../components.js';
import { homeMeta } from '../seo.js';
import { boatGrid } from '../boat-card.js';
import { today } from '../../util.js';

const perPerson = amount => `${formatBDT(amount)} per person`;

const BUDGETS = [
  { title: `Up to ${perPerson(3000)}`, query: 'basis=person&price_max=3000' },
  { title: `${formatBDT(3001)} to ${perPerson(7000)}`, query: 'basis=person&price_min=3001&price_max=7000' },
  { title: `${formatBDT(7001)} or more per person`, query: 'basis=person&price_min=7001' }
];

const EXPERIENCES = [
  { title: 'Day on the water', text: 'Go out and come back the same day.', query: 'duration=day' },
  { title: 'A night on the haor', text: 'Sleep aboard and wake up on the water.', query: 'duration=overnight' },
  { title: 'Longer journeys', text: 'Two nights or more, for the haor and the hills.', query: 'duration=multi' },
  { title: 'Meals included', text: 'Trips whose operator lists all main meals.', query: 'meals=full' },
  { title: 'AC cabins', text: 'Boats with at least one air-conditioned room.', query: 'ac=yes' },
  { title: 'Rooftop deck', text: 'Room to sit out and watch the water.', query: 'facility=rooftop' }
];

const linkCard = ({ href, title, text }) => html`<article class="card card--link"><div class="card__body">
<h3 class="card__title"><a href="${href}">${title}</a></h3>${text ? html`<p class="card__text">${text}</p>` : ''}
</div></article>`;

const sectionHeader = (title, action) => html`<div class="section-header"><h2>${title}</h2>${action ?? ''}</div>`;

function searchPanel(meta) {
  return html`<div class="container pub-search"><form class="panel pub-search__form" method="get" action="/boats" role="search" aria-label="Search boats" data-pub-search>
${field({ name: 'destination', label: 'Destination', type: 'select', options: [{ value: '', label: 'Anywhere' },
    ...meta.destinations.map(d => ({ value: d.slug, label: d.name }))] })}
${field({ name: 'duration', label: 'Trip length', type: 'select', options: [{ value: '', label: 'Any length' },
    { value: 'day', label: 'Day trip' }, { value: 'overnight', label: 'Overnight' }, { value: 'multi', label: 'Two nights or more' }] })}
${field({ name: 'guests', label: 'Guests', type: 'number', attrs: { min: 1, max: 1000, inputmode: 'numeric', placeholder: 'Any' } })}
${field({ name: 'date', label: 'Advertised departure', type: 'date', attrs: { min: today() } })}
<button class="btn btn--primary btn--lg pub-search__submit" type="submit">Show boats</button>
</form></div>`;
}

export function homePage({ boats, meta, baseUrl, user }) {
  return layout({
    ...homeMeta(baseUrl),
    user,
    active: 'home',
    styles: ['/css/public.css'],
    scripts: ['/js/public/search.js'],
    body: html`
<section class="hero"><div class="container">
<p class="eyebrow">Sunamganj, Bangladesh</p>
<h1>Find your boat on the <em>haor</em></h1>
<p class="lede">Compare houseboats, rooms, trips and advertised prices. Then call or WhatsApp the operator yourself.</p>
</div></section>
${searchPanel(meta)}

<section class="section"><div class="container">
${sectionHeader('Featured boats', html`<a class="btn btn--quiet" href="/boats">See all boats</a>`)}
${boats.length ? boatGrid(boats) : emptyState({
      title: 'No boats listed yet', headingLevel: 3,
      message: 'Operators can add their houseboat now. Please check back soon.',
      actions: html`<a class="btn btn--accent" href="/list-your-boat">List your boat</a>`
    })}
</div></section>

<section class="section section--tinted"><div class="container">
${sectionHeader('Popular destinations')}
<div class="grid grid--3">${meta.destinations.map(d => linkCard({
      href: `/boats?destination=${encodeURIComponent(d.slug)}`, title: d.name, text: d.description
    }))}</div>
</div></section>

<section class="section"><div class="container stack stack--lg">
<div>
${sectionHeader('Browse by category')}
<p class="muted">Each operator chooses the category for their boat.</p>
<div class="btn-row btn-row--stretch">${meta.categories.map(c => html`<a class="btn btn--secondary btn--lg" href="/boats?category=${encodeURIComponent(c.slug)}">${c.name}</a>`)}</div>
</div>
<div>
${sectionHeader('Budget, per person')}
<p class="muted">These search per-person prices only. Boats priced per room or for the whole boat are not in these results.</p>
<div class="btn-row btn-row--stretch">${BUDGETS.map(b => html`<a class="btn btn--secondary btn--lg" href="/boats?${b.query}">${b.title}</a>`)}</div>
</div>
</div></section>

<section class="section section--warm"><div class="container">
${sectionHeader('Trip experiences')}
<div class="grid grid--3">${EXPERIENCES.map(e => linkCard({ href: `/boats?${e.query}`, title: e.title, text: e.text }))}</div>
</div></section>

<section class="section"><div class="container">
${sectionHeader('How it works', html`<a class="btn btn--quiet" href="/how-it-works">Read more</a>`)}
<ol class="steps">
<li><h3 class="steps__title">Find a boat</h3><p>Search by destination, trip length, group size, facilities or price.</p></li>
<li><h3 class="steps__title">Compare the details</h3><p>See rooms, trips, meals, what is included and every price with its unit.</p></li>
<li><h3 class="steps__title">Contact the operator</h3><p>Call or send a WhatsApp message and agree the date, price and terms directly.</p></li>
</ol>
<p class="muted mt-md">Contacting an operator is not a booking, and nothing is paid on HaorBoard.</p>
</div></section>

<section class="section section--tight"><div class="container">
<div class="callout"><div><h2>Run a houseboat?</h2><p>Add your boat, rooms, trips and prices. Travellers contact you on your own phone.</p></div>
<a class="btn btn--accent btn--lg" href="/list-your-boat">List your boat</a></div>
</div></section>`
  });
}
