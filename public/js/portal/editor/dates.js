// Advertised departure dates: days the operator says the boat will leave.
import { el, formatDate, setBusy, toast } from '/js/ui.js';
import {
  call, check, confirmDialog, createPanel, dhakaToday, emptyEl, field, formEl, saveButton
} from '/js/portal/common.js';

export function datesStep(host, context) {
  const list = el('div');
  const panel = createPanel();
  const add = el('button', { class: 'btn btn--primary', type: 'button', onClick: () => openForm() }, 'Add a departure date');
  const tripName = id => context.boat.trips.find(trip => trip.id === id)?.name;

  function dateItem(date) {
    const past = date.departure_date < dhakaToday();
    const title = date.return_date && date.return_date !== date.departure_date
      ? `${formatDate(date.departure_date)} to ${formatDate(date.return_date)}`
      : formatDate(date.departure_date);
    return el('li', { class: 'panel portal-item' },
      el('div', { class: 'portal-item__main' },
        el('h3', { class: 'portal-item__title' }, title),
        el('p', { class: 'portal-item__meta' }, date.trip_id ? tripName(date.trip_id) : 'Any trip'),
        date.departure_info && el('p', { class: 'portal-item__meta' }, date.departure_info),
        past && el('p', {}, el('span', { class: 'badge badge--archived' }, 'Past date, travellers do not see it')),
        !past && date.hidden && el('p', {}, el('span', { class: 'badge badge--draft' }, 'Hidden from travellers')),
        el('div', { class: 'btn-row' },
          el('button', { class: 'btn btn--secondary btn--sm', type: 'button', 'aria-label': `Edit ${title}`, onClick: () => openForm(date) }, 'Edit'),
          !past && el('button', { class: 'btn btn--secondary btn--sm', type: 'button', onClick: event => toggle(event.currentTarget, date) }, date.hidden ? 'Show again' : 'Hide'),
          el('button', { class: 'btn btn--quiet btn--sm', type: 'button', 'aria-label': `Delete ${title}`, onClick: event => remove(event.currentTarget, date, title) }, 'Delete'))));
  }

  function draw() {
    const { schedules } = context.boat;
    const upcoming = schedules.filter(s => s.departure_date >= dhakaToday());
    const past = schedules.filter(s => s.departure_date < dhakaToday());
    list.replaceChildren(
      upcoming.length
        ? el('ul', { class: 'portal-list' }, upcoming.map(dateItem))
        : emptyEl('No upcoming dates', 'Dates are optional. Add them if you want travellers to know when you plan to leave.'),
      past.length ? el('details', { class: 'disclosure' }, el('summary', {}, `Past dates (${past.length})`),
        el('div', { class: 'disclosure__body' }, el('ul', { class: 'portal-list' }, past.map(dateItem)))) : '');
  }

  async function openForm(date) {
    const value = date || {};
    const form = formEl({
      onSubmit: async values => {
        await call(date ? `/api/operator/schedules/${date.id}` : `/api/operator/boats/${context.id}/schedules`,
          { method: date ? 'PATCH' : 'POST', body: values });
        panel.close();
        await context.reload();
        draw();
        toast('Date saved', { tone: 'success' });
      }
    },
    el('div', { class: 'form-grid' },
      field({ name: 'departure_date', label: 'Departure date', type: 'date', value: value.departure_date, attrs: { min: dhakaToday() } }),
      field({ name: 'return_date', label: 'Return date', type: 'date', optional: true, value: value.return_date, help: 'Leave empty to use the length of the trip.', attrs: { min: dhakaToday() } }),
      field({ name: 'trip_id', label: 'Which trip?', type: 'select', wide: true, value: value.trip_id ?? '',
        options: [{ value: '', label: 'Any trip' }, ...context.boat.trips.map(t => ({ value: t.id, label: t.name }))] }),
      field({ name: 'departure_info', label: 'Where and when to get on', optional: true, wide: true, value: value.departure_info, help: 'For example: Anwarpur ghat, 8 am.', attrs: { maxlength: 300 } }),
      field({ name: 'notes', label: 'Note for travellers', type: 'textarea', rows: 3, optional: true, wide: true, value: value.notes, attrs: { maxlength: 1000 } })),
    check('Hide this date from travellers', { name: 'hidden', checked: value.hidden }),
    el('div', { class: 'form-actions' }, saveButton('Save date'),
      el('button', { class: 'btn btn--quiet', type: 'button', onClick: () => panel.cancel() }, 'Cancel')));

    const { departure_date: departure, return_date: back } = form.elements;
    departure.addEventListener('change', () => {
      if (back.value && back.value < departure.value) back.value = '';
    });
    await panel.open(date?.id ?? 'new', date ? 'Edit departure date' : 'New departure date', form);
  }

  async function act(button, request, message) {
    setBusy(button, true);
    try {
      await request();
      await context.reload();
      draw();
      toast(message, { tone: 'success' });
    } catch (error) {
      setBusy(button, false);
      toast(error.message, { tone: 'danger' });
    }
  }

  const toggle = (button, date) => act(button,
    () => call(`/api/operator/schedules/${date.id}`, { method: 'PATCH', body: { hidden: !date.hidden } }),
    date.hidden ? 'Travellers can see this date again' : 'Date hidden');

  async function remove(button, date, title) {
    if (!await confirmDialog({ title: 'Delete this date?', message: title, confirmText: 'Delete date', danger: true })) return;
    panel.closeIf(date.id);
    await act(button, () => call(`/api/operator/schedules/${date.id}`, { method: 'DELETE' }), 'Date deleted');
  }

  draw();
  host.replaceChildren(
    el('p', {}, 'These are dates you advertise. HaorBoard does not know who is coming, so hide or delete a date when you no longer want it shown.'),
    list, el('div', { class: 'btn-row' }, add), panel.host);
}
