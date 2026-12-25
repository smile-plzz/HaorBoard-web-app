// The operator's boats, and the short form that starts a new one.
import { el, statusBadge, toast } from '/js/ui.js';
import { call, emptyEl, field, formEl, getMeta, pageTitle, plural, saveButton } from '/js/portal/common.js';

const addButton = () => el('a', { class: 'btn btn--primary', href: '#/boats/new' }, 'Add a boat');

function boatItem(boat) {
  return el('li', { class: 'panel portal-item portal-item--boat' },
    el('img', {
      class: 'portal-thumb',
      src: boat.cover || '/img/boat-placeholder-blue.svg',
      alt: boat.cover ? `Cover photo of ${boat.name}` : '',
      loading: 'lazy'
    }),
    el('div', { class: 'portal-item__main' },
      el('h2', { class: 'portal-item__title' }, el('a', { href: `#/boats/${boat.id}` }, boat.name)),
      el('p', { class: 'portal-item__meta' }, statusBadge(boat.listing_status),
        ` ${plural(boat.room_count, 'room type')}, ${plural(boat.photo_count, 'photo')}`),
      ['rejected', 'suspended'].includes(boat.listing_status) && boat.status_reason
        && el('p', { class: 'portal-reason pre-line' }, `Reason: ${boat.status_reason}`),
      el('div', { class: 'btn-row' },
        el('a', { class: 'btn btn--primary btn--sm', href: `#/boats/${boat.id}` }, 'Edit'),
        el('a', { class: 'btn btn--secondary btn--sm', href: `#/boats/${boat.id}/publish` }, 'Status'),
        el('a', { class: 'btn btn--quiet btn--sm', href: `/operator/preview/${boat.id}`, target: '_blank', rel: 'noopener' }, 'Preview'),
        boat.listing_status === 'published' && el('a', {
          class: 'btn btn--quiet btn--sm', href: `/boats/${encodeURIComponent(boat.slug)}`, target: '_blank', rel: 'noopener'
        }, 'Public page'))));
}

export async function boatList(page) {
  const { items } = await call('/api/operator/boats');
  page.replaceChildren(
    pageTitle('My boats', { actions: items.length ? addButton() : null }),
    items.length
      ? el('ul', { class: 'portal-list' }, items.map(boatItem))
      : emptyEl('You have not added a boat yet', 'Add your boat so travellers can find it and contact you.', addButton()));
}

export async function newBoat(page) {
  const meta = await getMeta();
  const form = formEl({
    class: 'panel',
    onSubmit: async values => {
      const { id } = await call('/api/operator/boats', { method: 'POST', body: values });
      toast('Saved as a draft. Now add the details.', { tone: 'success' });
      form.remove();
      location.hash = `#/boats/${id}/details`;
    }
  },
  el('div', { class: 'form-grid' },
    field({ name: 'name', label: 'Boat name', wide: true, help: 'The name painted on the boat.', attrs: { maxlength: 100, required: true } }),
    field({ name: 'location', label: 'Where the boat is', wide: true, help: 'For example Anwarpur ghat, Tahirpur.', attrs: { maxlength: 160 } }),
    field({ name: 'category', label: 'Category', type: 'select', optional: true, wide: true,
      options: [{ value: '', label: 'Choose a category' }, ...meta.categories.map(c => ({ value: c.slug, label: c.name }))] }),
    field({ name: 'description', label: 'About the boat', type: 'textarea', rows: 5, wide: true,
      help: 'What would you tell a traveller on the phone?', attrs: { maxlength: 5000 } })),
  el('div', { class: 'form-actions' }, saveButton('Save and continue'),
    el('a', { class: 'btn btn--quiet', href: '#/boats' }, 'Cancel')));

  page.replaceChildren(
    pageTitle('Add a boat', { lede: 'Start with the basics. Nothing is shown to travellers until you send it for review and it is approved.' }),
    form);
}
