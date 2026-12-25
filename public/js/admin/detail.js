// One listing: everything the operator entered, and the review decisions.
import { el, formatDate, priceText, promptDialog, setBusy, statusBadge, toast } from '/js/ui.js';
import {
  MEAL_LABELS, alertEl, call, confirmDialog, detailList, durationText, formatPhone, formatWhen, getMeta, pageTitle, safeUrl
} from '/js/portal/common.js';

const yesNo = value => (value ? 'Yes' : 'No');

const section = (title, ...children) => el('section', { class: 'panel portal-section' },
  el('h2', { class: 'panel__title' }, title), ...children);

const phoneLink = phone => (phone ? el('a', { href: `tel:${phone}` }, formatPhone(phone)) : '');

function photoGrid(photos, name) {
  if (!photos.length) return el('p', { class: 'muted' }, 'No photos.');
  return el('ul', { class: 'gallery' }, photos.map((photo, i) => {
    const label = photo.caption || `Photo ${i + 1} of ${name}`;
    return el('li', { class: 'gallery__item' },
      el('a', { href: photo.url, 'data-lightbox': '', 'data-caption': label },
        el('img', { src: photo.url, alt: label, loading: 'lazy' })),
      (photo.caption || photo.is_cover) && el('p', { class: 'gallery__caption' },
        [photo.is_cover ? 'Cover. ' : '', photo.caption]));
  }));
}

function priceLines(prices, boat) {
  if (!prices.length) return el('p', { class: 'muted' }, 'No prices.');
  return el('ul', { class: 'price-list' }, prices.map(price => el('li', {},
    el('span', {},
      el('strong', {}, priceText(price)),
      price.label && price.label !== price.unit ? ` (${price.label})` : '',
      price.guests_included ? ` · ${price.guests_included} guests included` : '',
      price.valid_date ? ` · for ${formatDate(price.valid_date)}` : ''),
    el('span', { class: 'muted small' }, [
      boat.rooms.find(r => r.id === price.room_id)?.name,
      boat.trips.find(t => t.id === price.trip_id)?.name
    ].filter(Boolean).join(' · ') || 'General'))));
}

export async function listing(page, { params: [id], refresh }) {
  const [boat, meta] = await Promise.all([call(`/api/admin/listings/${id}`), getMeta()]);
  const operator = boat.operator;
  const nameOf = (list, slug) => list.find(item => item.slug === slug)?.name ?? slug;
  const status = boat.listing_status;

  async function decide(button, action, { confirm, reason, done }) {
    const body = { action, seen_updated_at: boat.updated_at };
    if (reason) {
      const text = await promptDialog({ ...reason, label: 'Reason (the operator will read this)', danger: true, maxLength: 500 });
      if (text === null) return;
      body.reason = text;
    } else if (confirm && !await confirmDialog(confirm)) return;
    setBusy(button, true);
    try {
      await call(`/api/admin/listings/${id}/decision`, { method: 'POST', body });
      toast(done, { tone: 'success' });
    } catch (error) {
      toast(error.fields?.reason || error.message, { tone: 'danger' });
    }
    await refresh();
  }

  const action = (label, style, name, options) => el('button', {
    class: `btn ${style}`, type: 'button', onClick: event => decide(event.currentTarget, name, options)
  }, label);

  const actions = [
    status === 'pending' && action('Approve', 'btn--primary', 'approve', {
      confirm: { title: 'Publish this listing?', message: `${boat.name} will be shown to travellers.`, confirmText: 'Approve and publish' },
      done: 'Listing approved'
    }),
    status === 'pending' && action('Do not approve', 'btn--danger', 'reject', {
      reason: { title: 'Do not approve this listing?', message: 'Say what the operator needs to fix.', confirmText: 'Do not approve' },
      done: 'Listing not approved'
    }),
    ['published', 'pending', 'draft'].includes(status) && action('Suspend', 'btn--danger', 'suspend', {
      reason: { title: 'Suspend this listing?', message: 'Travellers stop seeing it until you reinstate it.', confirmText: 'Suspend listing' },
      done: 'Listing suspended'
    }),
    status === 'suspended' && action('Reinstate', 'btn--primary', 'reinstate', {
      confirm: { title: 'Reinstate this listing?', message: 'It goes back to draft. The operator must send it for review again.', confirmText: 'Reinstate' },
      done: 'Listing reinstated as a draft'
    }),
    boat.edited_after_review && action('Mark as reviewed', 'btn--secondary', 'mark_reviewed', { done: 'Marked as reviewed' }),
    boat.featured
      ? action('Remove from featured', 'btn--secondary', 'unfeature', { done: 'No longer featured' })
      : action('Feature', 'btn--secondary', 'feature', { done: 'Listing featured' })
  ];

  const boatPhotos = boat.photos.filter(p => p.room_id === null);
  const link = safeUrl(boat.source_url);

  page.replaceChildren(
    el('p', {}, el('a', { class: 'btn btn--quiet btn--sm', href: '#/listings' }, 'Back to listings')),
    pageTitle(boat.name, { eyebrow: 'Listing' }),
    el('div', { class: 'stack' },
      el('div', { class: 'cluster portal-badges' },
        statusBadge(status),
        boat.edited_after_review && el('span', { class: 'badge badge--pending' }, 'Edited since approval'),
        boat.featured && el('span', { class: 'badge badge--featured' }, 'Featured'),
        boat.is_demo && el('span', { class: 'badge badge--demo' }, 'Demonstration listing')),
      ['rejected', 'suspended'].includes(status) && alertEl('danger', 'Reason given to the operator', boat.status_reason),
      operator.status === 'suspended' && alertEl('warning', 'The operator account is suspended', 'Travellers cannot see any listing of this account.'),
      el('div', { class: 'btn-row portal-decisions' }, actions,
        el('a', { class: 'btn btn--quiet', href: `/operator/preview/${boat.id}`, target: '_blank', rel: 'noopener' }, 'Preview'),
        status === 'published' && el('a', { class: 'btn btn--quiet', href: `/boats/${encodeURIComponent(boat.slug)}`, target: '_blank', rel: 'noopener' }, 'Public page')),
      el('p', { class: 'muted small' }, [
        boat.submitted_at ? `Sent for review ${formatWhen(boat.submitted_at)}` : 'Never sent for review',
        `Last changed ${formatWhen(boat.updated_at)}`
      ].join(' · '))),

    section('Operator', detailList([
      ['Name', operator.name],
      ['Business', operator.business_name],
      ['Sign-in number', phoneLink(operator.phone)],
      ['Number for travellers', phoneLink(operator.contact_phone)],
      ['WhatsApp', formatPhone(operator.whatsapp)],
      ['Email', operator.email],
      ['Address', operator.address],
      ['Operates from', operator.operating_location],
      ['About the business', operator.description],
      ['Account', operator.status === 'suspended' ? 'Suspended' : operator.status === 'active' ? 'Active' : 'No account']
    ])),

    section('The boat', detailList([
      ['Name', boat.name],
      ['Short line', boat.tagline],
      ['Where', boat.location],
      ['Category', boat.category && nameOf(meta.categories, boat.category)],
      ['Most guests', boat.total_capacity],
      ['Decks', boat.decks],
      ['About', boat.description],
      ['Best things', boat.highlights],
      ['Facilities', boat.facilities.map(slug => nameOf(meta.facilities, slug)).join(', ')],
      ['Toilets and washing', boat.bathroom_info],
      ['Food and dining', boat.dining_info],
      ['Children', boat.child_policy],
      ['Extra guests', boat.extra_guest_policy],
      ['Cancellation', boat.cancellation_policy],
      ['Web page', link ? el('a', { href: link, target: '_blank', rel: 'noopener noreferrer nofollow' }, link) : boat.source_url]
    ])),

    section(`Boat photos (${boatPhotos.length})`, photoGrid(boatPhotos, boat.name)),

    section(`Rooms (${boat.rooms.length})`, boat.rooms.length
      ? boat.rooms.map(room => {
        const photos = boat.photos.filter(p => p.room_id === room.id);
        return el('div', { class: 'portal-sub' },
          el('h3', {}, room.name, room.published ? '' : ' (hidden from travellers)'),
          detailList([
            ['Sleeps', room.capacity],
            ['Rooms like this', room.quantity],
            ['Beds', room.bed_type],
            ['AC', yesNo(room.has_ac)],
            ['Own bathroom', yesNo(room.attached_bathroom)],
            ['About', room.description],
            ['Things in the room', room.features]
          ]),
          photos.length ? photoGrid(photos, room.name) : el('p', { class: 'muted' }, 'No room photos.'));
      })
      : el('p', { class: 'muted' }, 'No rooms.')),

    section(`Trips (${boat.trips.length})`, boat.trips.length
      ? boat.trips.map(trip => el('div', { class: 'portal-sub' },
        el('h3', {}, trip.name, trip.published ? '' : ' (hidden from travellers)'),
        detailList([
          ['Length', durationText(trip)],
          ['Boarding point', trip.boarding_point],
          ['Places', trip.destinations.map(slug => nameOf(meta.destinations, slug)).join(', ')],
          ['Plan', trip.itinerary],
          ['Meals', MEAL_LABELS[trip.meal_plan]],
          ['About the food', trip.meals_note],
          ['Things to do', trip.activities],
          ['Included', trip.inclusions],
          ['Not included', trip.exclusions],
          ['Other charges', trip.extra_charges]
        ])))
      : el('p', { class: 'muted' }, 'No trips.')),

    section(`Prices (${boat.prices.length})`, priceLines(boat.prices, boat)),

    section(`Departure dates (${boat.schedules.length})`, boat.schedules.length
      ? el('ul', { class: 'date-list' }, boat.schedules.map(date => el('li', {},
        el('span', { class: 'date-list__date' }, formatDate(date.departure_date)),
        el('span', { class: 'pre-line portal-break' }, [
          `Returns ${formatDate(date.return_date)}`,
          boat.trips.find(t => t.id === date.trip_id)?.name ?? 'Any trip',
          date.departure_info,
          date.notes,
          date.hidden ? 'Hidden from travellers' : ''
        ].filter(Boolean).join('\n')))))
      : el('p', { class: 'muted' }, 'No dates.')));
}
