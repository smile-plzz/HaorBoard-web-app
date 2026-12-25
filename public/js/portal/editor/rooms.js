import { el, priceText, setBusy, toast } from '/js/ui.js';
import {
  call, check, confirmDialog, createPanel, emptyEl, field, formEl, plural, saveButton
} from '/js/portal/common.js';
import { photoManager } from '/js/portal/photos.js';

export function roomsStep(host, context) {
  const list = el('div');
  const panel = createPanel();
  const add = el('button', { class: 'btn btn--primary', type: 'button', onClick: () => openForm() }, 'Add a room');

  const photosOf = room => context.boat.photos.filter(photo => photo.room_id === room.id);

  function roomItem(room) {
    const prices = context.boat.prices.filter(price => price.room_id === room.id);
    const facts = [
      `Sleeps ${room.capacity}`,
      plural(room.quantity, 'room') + ' like this',
      room.bed_type,
      room.has_ac ? 'AC' : 'No AC',
      room.attached_bathroom ? 'Attached bathroom' : ''
    ].filter(Boolean).join(' · ');
    return el('li', { class: 'panel portal-item' },
      el('div', { class: 'portal-item__main' },
        el('h3', { class: 'portal-item__title' }, room.name),
        el('p', { class: 'portal-item__meta' }, facts),
        !room.published && el('p', {}, el('span', { class: 'badge badge--draft' }, 'Hidden from travellers')),
        prices.length
          ? el('p', { class: 'portal-item__meta' }, prices.map(priceText).join(' · '))
          : el('p', { class: 'portal-item__meta' }, 'No price yet. ', el('a', { href: `#/boats/${context.id}/prices` }, 'Add prices')),
        el('div', { class: 'btn-row' },
          el('button', { class: 'btn btn--secondary btn--sm', type: 'button', onClick: () => openForm(room) }, 'Edit'),
          el('button', { class: 'btn btn--secondary btn--sm', type: 'button', onClick: () => openPhotos(room) },
            `Room photos (${photosOf(room).length})`),
          el('button', { class: 'btn btn--quiet btn--sm', type: 'button', onClick: event => remove(event.currentTarget, room) }, 'Delete'))));
  }

  function draw() {
    const { rooms } = context.boat;
    list.replaceChildren(rooms.length
      ? el('ul', { class: 'portal-list' }, rooms.map(roomItem))
      : emptyEl('No rooms yet', 'Add each kind of room once. If you have 3 rooms that are the same, add one and say there are 3.'));
  }

  async function openForm(room) {
    const value = room || { quantity: 1, published: true };
    const form = formEl({
      onSubmit: async values => {
        await call(room ? `/api/operator/rooms/${room.id}` : `/api/operator/boats/${context.id}/rooms`,
          { method: room ? 'PATCH' : 'POST', body: values });
        panel.close();
        await context.reload();
        draw();
        toast(room ? 'Room saved' : 'Room saved. You can add its photos with “Room photos”.', { tone: 'success' });
      }
    },
    el('div', { class: 'form-grid' },
      field({ name: 'name', label: 'Room name', wide: true, value: value.name, help: 'For example: Cabin, Deluxe cabin, Deck space.', attrs: { maxlength: 80 } }),
      field({ name: 'capacity', label: 'People who can sleep in one room', type: 'number', value: value.capacity, attrs: { min: 1, max: 100, inputmode: 'numeric' } }),
      field({ name: 'quantity', label: 'How many rooms like this', type: 'number', value: value.quantity, attrs: { min: 1, max: 100, inputmode: 'numeric' } }),
      field({ name: 'bed_type', label: 'Beds', optional: true, wide: true, value: value.bed_type, help: 'For example: 2 single beds.', attrs: { maxlength: 80 } })),
    el('div', {},
      check('This room has AC', { name: 'has_ac', checked: value.has_ac }),
      check('It has its own bathroom', { name: 'attached_bathroom', checked: value.attached_bathroom }),
      check('Show this room to travellers', { name: 'published', checked: value.published })),
    el('div', { class: 'form-grid' },
      field({ name: 'description', label: 'About the room', type: 'textarea', rows: 3, optional: true, wide: true, value: value.description, attrs: { maxlength: 2000 } }),
      field({ name: 'features', label: 'Things in the room', type: 'textarea', rows: 3, optional: true, wide: true, value: value.features, help: 'One on each line, for example: Fan' })),
    el('div', { class: 'form-actions' }, saveButton('Save room'),
      el('button', { class: 'btn btn--quiet', type: 'button', onClick: () => panel.cancel() }, 'Cancel')));
    await panel.open(room?.id ?? 'new', room ? `Edit ${room.name}` : 'New room', form);
  }

  async function openPhotos(room) {
    await panel.open(room.id, `Photos of ${room.name}`,
      photoManager({ context, roomId: room.id, limit: 10, onChange: draw }));
  }

  async function remove(button, room) {
    const sure = await confirmDialog({
      title: `Delete ${room.name}?`,
      message: 'Its photos and prices are deleted with it. This cannot be undone.',
      confirmText: 'Delete room',
      danger: true
    });
    if (!sure) return;
    setBusy(button, true);
    try {
      await call(`/api/operator/rooms/${room.id}`, { method: 'DELETE' });
      panel.closeIf(room.id);
      await context.reload();
      draw();
      toast('Room deleted', { tone: 'success' });
    } catch (error) {
      setBusy(button, false);
      toast(error.message, { tone: 'danger' });
    }
  }

  draw();
  host.replaceChildren(list, el('div', { class: 'btn-row' }, add), panel.host);
}
