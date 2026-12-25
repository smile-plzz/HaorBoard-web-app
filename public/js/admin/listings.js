// The listing queue with filters kept in the address, so Back returns to the same list.
import { STATUS_LABELS, el, statusBadge } from '/js/ui.js';
import { call, check, emptyEl, field, formEl, formatDay, pageTitle, pager, plural, tableEl } from '/js/portal/common.js';

const href = params => `#/listings${params.size ? `?${params}` : ''}`;

export async function listings(page, { query, refresh }) {
  const data = await call(`/api/admin/listings?${query}`);

  const form = formEl({
    class: 'panel portal-filters',
    watched: false,
    onSubmit: values => {
      const next = new URLSearchParams();
      if (values.status) next.set('status', values.status);
      if (values.edited) next.set('edited', '1');
      if (values.q.trim()) next.set('q', values.q.trim());
      const target = href(next);
      if (location.hash === target) return refresh();
      location.hash = target;
    }
  },
  el('div', { class: 'form-grid' },
    field({ name: 'status', label: 'Status', type: 'select', value: query.get('status') ?? '',
      options: [{ value: '', label: 'All' }, ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))] }),
    field({ name: 'q', label: 'Search boat or business', type: 'search', value: query.get('q') ?? '', attrs: { maxlength: 80 } })),
  check('Only listings edited since approval', { name: 'edited', checked: query.get('edited') === '1' }),
  el('div', { class: 'form-actions' },
    el('button', { class: 'btn btn--primary', type: 'submit' }, 'Show'),
    el('a', { class: 'btn btn--quiet', href: '#/listings' }, 'Clear')));

  const rows = data.items.map(item => [
    el('a', { href: `#/listings/${item.id}` }, item.name),
    item.operator_name,
    el('span', { class: 'portal-badges' },
      statusBadge(item.listing_status),
      item.edited_after_review && el('span', { class: 'badge badge--pending' }, 'Edited'),
      item.featured && el('span', { class: 'badge badge--featured' }, 'Featured'),
      item.is_demo && el('span', { class: 'badge badge--demo' }, 'Demonstration')),
    formatDay(item.updated_at)
  ]);

  const pageLink = number => {
    const next = new URLSearchParams(query);
    next.set('page', number);
    return href(next);
  };

  page.replaceChildren(
    pageTitle('Listings'),
    form,
    el('p', { class: 'muted mt-md', role: 'status' }, plural(data.total, 'listing')),
    data.items.length
      ? tableEl(['Boat', 'Operator', 'Status', 'Updated'], rows)
      : emptyEl('No listings match', 'Change the filters and try again.'),
    pager(data.page, data.pages, pageLink) ?? '');
}
