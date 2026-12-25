import { el, statusBadge } from '/js/ui.js';
import { alertEl, call, emptyEl, formatDay, pageTitle, statEl } from '/js/portal/common.js';

const addButton = () => el('a', { class: 'btn btn--primary', href: '#/boats/new' }, 'Add a boat');

export async function dashboard(page) {
  const [overview, operator] = await Promise.all([call('/api/operator/overview'), call('/api/operator/profile')]);
  const parts = [pageTitle('Your dashboard', {
    eyebrow: operator.business_name,
    lede: `Welcome, ${operator.name}.`,
    actions: overview.boats ? [addButton(), el('a', { class: 'btn btn--secondary', href: '#/boats' }, 'My boats')] : null
  })];

  if (!operator.contact_phone && !operator.whatsapp) {
    parts.push(alertEl('warning', 'Travellers cannot contact you yet',
      'Add a phone or WhatsApp number to your profile.',
      el('a', { class: 'btn btn--primary', href: '#/profile' }, 'Add a number')));
  }

  if (!overview.boats) {
    parts.push(emptyEl('Add your first boat',
      'Write about the boat, add photos, rooms, trips and prices, then send it for review. You can save and come back at any time.',
      addButton()));
  } else {
    parts.push(
      el('ul', { class: 'stats' },
        statEl('Boats', overview.boats, { href: '#/boats' }),
        statEl('Published', overview.published, { hint: 'Travellers can see these' }),
        statEl('Waiting for review', overview.pending),
        statEl('Drafts', overview.drafts, { hint: 'Not sent yet' }),
        statEl('Room types', overview.rooms),
        statEl('Views', overview.views_30d, { hint: 'Last 30 days' }),
        statEl('Call taps', overview.call_clicks_30d, { hint: 'Last 30 days' }),
        statEl('WhatsApp taps', overview.whatsapp_clicks_30d, { hint: 'Last 30 days' })),
      el('p', { class: 'muted small mt-sm' },
        'A tap means someone pressed the Call or WhatsApp button on your listing. It is not a confirmed inquiry: HaorBoard cannot know whether a call or message followed.'),
      el('section', { class: 'portal-section' },
        el('h2', {}, 'Recent activity'),
        el('ul', { class: 'portal-list' }, overview.recent.map(boat => el('li', { class: 'panel portal-item' },
          el('div', { class: 'portal-item__main' },
            el('h3', { class: 'portal-item__title' }, el('a', { href: `#/boats/${boat.id}/publish` }, boat.name)),
            el('p', { class: 'portal-item__meta' }, statusBadge(boat.listing_status), ` Updated ${formatDay(boat.updated_at)}`),
            ['rejected', 'suspended'].includes(boat.listing_status) && boat.status_reason
              && el('p', { class: 'portal-reason pre-line' }, `Reason: ${boat.status_reason}`)))))));
  }
  page.replaceChildren(...parts);
}
