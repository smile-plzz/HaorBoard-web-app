// Prices in plain words. Every amount is always shown with what it is for.
import { el, formatBDT, formatDate, setBusy, toast } from '/js/ui.js';
import {
  call, choiceGroup, confirmDialog, createPanel, dhakaToday, emptyEl, field, formEl, saveButton
} from '/js/portal/common.js';

/** Same wording as the server's `unit` field. */
function unitFor({ basis, room_id: roomId, label }) {
  if (basis === 'person') return 'per person';
  if (basis === 'room') return 'per room';
  if (basis === 'boat') return 'whole boat, per trip';
  if (basis === 'night') return roomId ? 'per room per night' : 'whole boat per night';
  if (basis === 'package') return 'per trip package';
  return label || '…';
}

/** "৳12,000 per person (AC cabin) · 4 guests included · for 12 Jan 2027" */
function sentence(price) {
  const unit = price.unit || unitFor(price);
  return [
    `${formatBDT(price.amount)} ${unit}${price.label && price.label !== unit ? ` (${price.label})` : ''}`,
    price.guests_included ? `${price.guests_included} guests included` : '',
    price.valid_date ? `for ${formatDate(price.valid_date)}` : ''
  ].filter(Boolean).join(' · ');
}

export function pricesStep(host, context) {
  const list = el('div', { class: 'stack' });
  const panel = createPanel();
  const add = el('button', { class: 'btn btn--primary', type: 'button', onClick: () => openForm() }, 'Add a price');
  const roomName = id => context.boat.rooms.find(room => room.id === id)?.name;
  const tripName = id => context.boat.trips.find(trip => trip.id === id)?.name;

  function priceItem(price) {
    return el('li', { class: 'panel portal-item' },
      el('div', { class: 'portal-item__main' },
        el('p', { class: 'portal-price' }, sentence(price)),
        price.room_id && price.trip_id && el('p', { class: 'portal-item__meta' }, `Only for the trip: ${tripName(price.trip_id)}`),
        el('div', { class: 'btn-row' },
          el('button', { class: 'btn btn--secondary btn--sm', type: 'button', 'aria-label': `Edit price ${sentence(price)}`, onClick: () => openForm(price) }, 'Edit'),
          el('button', { class: 'btn btn--quiet btn--sm', type: 'button', 'aria-label': `Delete price ${sentence(price)}`, onClick: event => remove(event.currentTarget, price) }, 'Delete'))));
  }

  function draw() {
    const { prices, rooms, trips } = context.boat;
    if (!prices.length) {
      list.replaceChildren(emptyEl('No prices yet', 'Without a price, travellers see “Ask the operator for the price”.'));
      return;
    }
    const groups = [
      ['General prices', prices.filter(p => !p.room_id && !p.trip_id)],
      ...trips.map(trip => [`Trip: ${trip.name}`, prices.filter(p => !p.room_id && p.trip_id === trip.id)]),
      ...rooms.map(room => [`Room: ${room.name}`, prices.filter(p => p.room_id === room.id)])
    ].filter(([, items]) => items.length);
    list.replaceChildren(...groups.map(([title, items]) => el('div', {},
      el('h3', { class: 'portal-group__title' }, title),
      el('ul', { class: 'portal-list' }, items.map(priceItem)))));
  }

  async function openForm(price) {
    const value = price || { basis: '' };
    const { rooms, trips } = context.boat;
    const forWhat = choiceGroup({
      legend: 'What is this price for?', name: 'basis', type: 'radio', selected: value.basis,
      options: [
        { value: 'person', label: 'Each person', help: 'The price for one traveller' },
        { value: 'room', label: 'One room', help: rooms.length ? 'The price of one room for the trip' : 'Add a room first, in the Rooms step', disabled: !rooms.length },
        { value: 'boat', label: 'The whole boat', help: 'One group takes the whole boat for a trip' },
        { value: 'night', label: 'One night', help: 'A price for each night' },
        { value: 'package', label: 'A trip package', help: 'One fixed price for a package' },
        { value: 'custom', label: 'Something else', help: 'Write it yourself, for example: per child' }
      ]
    });
    forWhat.classList.add('portal-choice');

    const roomField = field({ name: 'room_id', label: 'Which room?', type: 'select', wide: true, value: value.room_id ?? '',
      options: [{ value: '', label: 'Choose a room' }, ...rooms.map(r => ({ value: r.id, label: r.name }))] });
    const customField = field({ name: 'label', label: 'Write what the price is for', wide: true,
      value: value.basis === 'custom' ? value.label : '', help: 'Travellers see these words after the amount, for example: per child.',
      attrs: { maxlength: 60 } });
    const noteField = field({ name: 'note', label: 'Short note', optional: true, wide: true,
      value: value.basis === 'custom' ? '' : value.label, help: 'Shown in brackets, for example: AC room.', attrs: { maxlength: 60 } });
    const guestsField = field({ name: 'guests_included', label: 'Guests included in this price', type: 'number', optional: true, wide: true,
      value: value.guests_included, attrs: { min: 1, max: 1000, inputmode: 'numeric' } });
    const preview = el('div', { class: 'portal-preview', role: 'status', 'aria-live': 'polite' });

    const more = el('details', { class: 'disclosure', open: Boolean(value.trip_id || value.valid_date || value.guests_included || (value.basis !== 'custom' && value.label)) },
      el('summary', {}, 'More options'),
      el('div', { class: 'disclosure__body form-grid' },
        trips.length > 0 && field({ name: 'trip_id', label: 'Only for one trip', type: 'select', optional: true, wide: true, value: value.trip_id ?? '',
          options: [{ value: '', label: 'Every trip' }, ...trips.map(t => ({ value: t.id, label: t.name }))] }),
        field({ name: 'valid_date', label: 'Only for one departure date', type: 'date', optional: true, wide: true, value: value.valid_date,
          help: 'A special price for that day. It replaces the usual price of the same kind.', attrs: { min: dhakaToday() } }),
        guestsField,
        noteField));

    const form = formEl({
      onSubmit: async values => {
        const custom = values.basis === 'custom';
        const body = {
          basis: values.basis ?? '',
          amount: values.amount,
          room_id: values.basis === 'boat' ? '' : values.room_id,
          trip_id: values.trip_id ?? '',
          valid_date: values.valid_date,
          guests_included: values.basis === 'person' ? '' : values.guests_included,
          label: custom ? values.label : values.note
        };
        await call(price ? `/api/operator/prices/${price.id}` : `/api/operator/boats/${context.id}/prices`,
          { method: price ? 'PATCH' : 'POST', body });
        panel.close();
        await context.reload();
        draw();
        toast('Price saved', { tone: 'success' });
      }
    },
    forWhat,
    el('div', { class: 'form-grid' },
      field({ name: 'amount', label: 'Amount in taka', type: 'number', prefix: '৳', wide: true, value: value.amount, attrs: { min: 1, max: 10000000, inputmode: 'numeric' } }),
      roomField,
      customField),
    preview,
    more,
    el('div', { class: 'form-actions' }, saveButton('Save price'),
      el('button', { class: 'btn btn--quiet', type: 'button', onClick: () => panel.cancel() }, 'Cancel')));

    const { elements } = form;
    function update() {
      const basis = elements.basis.value;
      const roomLabel = roomField.querySelector('label');
      const blank = elements.room_id.options[0];
      roomField.hidden = !basis || basis === 'boat' || !rooms.length;
      roomLabel.textContent = basis === 'room' ? 'Which room?' : basis === 'night' ? 'A night in…' : 'Only for one room (optional)';
      blank.textContent = basis === 'room' ? 'Choose a room' : basis === 'night' ? 'The whole boat' : 'Every room';
      customField.hidden = basis !== 'custom';
      noteField.hidden = basis === 'custom';
      guestsField.hidden = basis === 'person';

      const amount = Number(elements.amount.value);
      const roomId = basis === 'boat' ? null : Number(elements.room_id.value) || null;
      const tripId = Number(elements.trip_id?.value) || null;
      if (!basis || !Number.isInteger(amount) || amount < 1) {
        preview.replaceChildren(el('p', { class: 'muted' }, 'Choose what the price is for and type the amount. You will see here how travellers read it.'));
        return;
      }
      const draft = {
        amount, basis, room_id: roomId,
        label: basis === 'custom' ? elements.label.value.trim() : elements.note.value.trim(),
        guests_included: basis === 'person' ? null : Number(elements.guests_included.value) || null,
        valid_date: elements.valid_date.value
      };
      const shownUnder = [
        roomId ? `the room “${roomName(roomId)}”` : '',
        tripId ? `the trip “${tripName(tripId)}”` : ''
      ].filter(Boolean).join(', ');
      preview.replaceChildren(
        el('p', {}, 'Travellers will see: ', el('strong', {}, sentence(draft))),
        el('p', { class: 'muted small' }, shownUnder ? `Shown with ${shownUnder}.` : 'Shown as a general price for this boat.'));
    }
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    update();
    await panel.open(price?.id ?? 'new', price ? 'Edit price' : 'New price', form);
  }

  async function remove(button, price) {
    if (!await confirmDialog({ title: 'Delete this price?', message: sentence(price), confirmText: 'Delete price', danger: true })) return;
    setBusy(button, true);
    try {
      await call(`/api/operator/prices/${price.id}`, { method: 'DELETE' });
      panel.closeIf(price.id);
      await context.reload();
      draw();
      toast('Price deleted', { tone: 'success' });
    } catch (error) {
      setBusy(button, false);
      toast(error.message, { tone: 'danger' });
    }
  }

  draw();
  host.replaceChildren(
    el('p', {}, 'Each price says what it is for, so nobody is confused. You can add more than one, for example a price per person and a price for the whole boat. HaorBoard never turns one kind into another.'),
    list, el('div', { class: 'btn-row' }, add), panel.host);
}
