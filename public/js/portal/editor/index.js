// The boat editor: seven steps over one boat record.
import { el, statusBadge, toast } from '/js/ui.js';
import { call, dhakaToday, getMeta } from '/js/portal/common.js';
import { detailsStep } from '/js/portal/editor/details.js';
import { photosStep } from '/js/portal/editor/photos-step.js';
import { roomsStep } from '/js/portal/editor/rooms.js';
import { tripsStep } from '/js/portal/editor/trips.js';
import { pricesStep } from '/js/portal/editor/prices.js';
import { datesStep } from '/js/portal/editor/dates.js';
import { publishStep } from '/js/portal/editor/publish.js';

const STEPS = [
  { id: 'details', label: 'Details', render: detailsStep },
  { id: 'photos', label: 'Photos', render: photosStep, count: boat => boat.photos.filter(p => p.room_id === null).length },
  { id: 'rooms', label: 'Rooms', render: roomsStep, count: boat => boat.rooms.length },
  { id: 'trips', label: 'Trips', render: tripsStep, count: boat => boat.trips.length },
  { id: 'prices', label: 'Prices', render: pricesStep, count: boat => boat.prices.length },
  { id: 'dates', label: 'Dates', render: datesStep, count: boat => boat.schedules.filter(s => s.departure_date >= dhakaToday()).length },
  { id: 'publish', label: 'Publish', render: publishStep }
];

export async function editor(page, { params: [id, stepId], refresh }) {
  const [boat, meta] = await Promise.all([call(`/api/operator/boats/${id}`), getMeta()]);
  const at = Math.max(0, STEPS.findIndex(step => step.id === stepId));
  const step = STEPS[at];
  const header = el('header', { class: 'page-header portal-editor-header' });
  const nav = el('nav', { class: 'portal-steps', 'aria-label': 'Steps for this boat' });

  function drawHeader() {
    const { boat: current } = context;
    header.replaceChildren(
      el('p', { class: 'eyebrow' }, 'Your boat'),
      el('h1', {}, current.name),
      el('div', { class: 'cluster' },
        statusBadge(current.listing_status),
        el('a', { class: 'btn btn--secondary btn--sm', href: `/operator/preview/${current.id}`, target: '_blank', rel: 'noopener' }, 'Preview'),
        el('a', { class: 'btn btn--quiet btn--sm', href: '#/boats' }, 'All my boats')));
    nav.replaceChildren(el('ol', {}, STEPS.map((item, i) => el('li', {},
      el('a', {
        class: 'portal-steps__link',
        href: `#/boats/${current.id}/${item.id}`,
        'aria-current': item.id === step.id ? 'step' : null
      },
      el('span', { class: 'portal-steps__number', 'aria-hidden': 'true' }, String(i + 1)),
      el('span', {}, item.label),
      item.count && el('span', { class: 'tabs__count' }, String(item.count(current))))))));
  }

  const context = {
    id: boat.id,
    boat,
    meta,
    refresh,
    /**
     * Fetches the record again after a change and updates the header and step counts. It never
     * throws: the change is already saved, so a form must not report it as failed.
     */
    async reload() {
      try {
        context.boat = await call(`/api/operator/boats/${id}`);
        drawHeader();
      } catch (error) {
        toast(`${error.message} Reload the page to see the latest changes.`, { tone: 'danger' });
      }
      return context.boat;
    }
  };
  drawHeader();

  const content = el('div', { class: 'portal-step' });
  const link = (item, text, style) => el('a', { class: `btn ${style}`, href: `#/boats/${boat.id}/${item.id}` }, text);
  page.replaceChildren(header, nav,
    el('h2', { 'data-focus': '', class: 'portal-step__title' }, `Step ${at + 1} of ${STEPS.length}: ${step.label}`),
    content,
    el('div', { class: 'btn-row portal-step__nav' },
      at > 0 && link(STEPS[at - 1], `Back: ${STEPS[at - 1].label}`, 'btn--secondary'),
      at < STEPS.length - 1 && link(STEPS[at + 1], `Next: ${STEPS[at + 1].label}`, 'btn--accent')));
  await step.render(content, context);
}
