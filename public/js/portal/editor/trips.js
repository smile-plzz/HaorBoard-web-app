import { el, priceText, setBusy, toast } from '/js/ui.js';
import {
  MEAL_LABELS, call, check, choiceGroup, confirmDialog, createPanel, durationText, emptyEl, field, formEl, saveButton
} from '/js/portal/common.js';

const LENGTHS = { day: [1, 0], overnight: [2, 1], multi: [3, 2] };

export function tripsStep(host, context) {
  const list = el('div');
  const panel = createPanel();
  const add = el('button', { class: 'btn btn--primary', type: 'button', onClick: () => openForm() }, 'Add a trip');
  const placeName = slug => context.meta.destinations.find(d => d.slug === slug)?.name ?? slug;

  function tripItem(trip) {
    const prices = context.boat.prices.filter(price => price.trip_id === trip.id && !price.room_id);
    return el('li', { class: 'panel portal-item' },
      el('div', { class: 'portal-item__main' },
        el('h3', { class: 'portal-item__title' }, trip.name),
        el('p', { class: 'portal-item__meta' },
          [durationText(trip), MEAL_LABELS[trip.meal_plan], trip.boarding_point && `Board at ${trip.boarding_point}`]
            .filter(Boolean).join(' · ')),
        trip.destinations.length > 0 && el('p', { class: 'portal-item__meta' }, `Visits: ${trip.destinations.map(placeName).join(', ')}`),
        !trip.published && el('p', {}, el('span', { class: 'badge badge--draft' }, 'Hidden from travellers')),
        prices.length > 0 && el('p', { class: 'portal-item__meta' }, prices.map(priceText).join(' · ')),
        el('div', { class: 'btn-row' },
          el('button', { class: 'btn btn--secondary btn--sm', type: 'button', onClick: () => openForm(trip) }, 'Edit'),
          el('button', { class: 'btn btn--quiet btn--sm', type: 'button', onClick: event => remove(event.currentTarget, trip) }, 'Delete'))));
  }

  function draw() {
    const { trips } = context.boat;
    list.replaceChildren(trips.length
      ? el('ul', { class: 'portal-list' }, trips.map(tripItem))
      : emptyEl('No trips yet', 'Describe the trips you run: how long, where you go, what is included.'));
  }

  async function openForm(trip) {
    const value = trip || { duration_type: 'overnight', days: 2, nights: 1, meal_plan: 'unspecified', destinations: [], published: true };
    const length = el('div', { class: 'form-grid' },
      field({ name: 'days', label: 'Days', type: 'number', value: value.days, attrs: { min: 1, max: 30, inputmode: 'numeric' } }),
      field({ name: 'nights', label: 'Nights on the boat', type: 'number', value: value.nights, attrs: { min: 0, max: 30, inputmode: 'numeric' } }));
    const duration = choiceGroup({
      legend: 'How long is the trip?', name: 'duration_type', type: 'radio', selected: value.duration_type,
      options: [
        { value: 'day', label: 'Day trip', help: 'No night on the boat' },
        { value: 'overnight', label: 'With one night' },
        { value: 'multi', label: 'Two nights or more' }
      ]
    });
    const text = (name, label, help, maxlength, rows = 3) => field({
      name, label, help, type: 'textarea', rows, optional: true, wide: true, value: value[name], attrs: { maxlength }
    });

    const form = formEl({
      onSubmit: async values => {
        values.destinations ??= [];
        if (values.duration_type === 'day') Object.assign(values, { days: 1, nights: 0 });
        await call(trip ? `/api/operator/trips/${trip.id}` : `/api/operator/boats/${context.id}/trips`,
          { method: trip ? 'PATCH' : 'POST', body: values });
        panel.close();
        await context.reload();
        draw();
        toast('Trip saved', { tone: 'success' });
      }
    },
    el('div', { class: 'form-grid' },
      field({ name: 'name', label: 'Trip name', wide: true, value: value.name, help: 'For example: Tanguar Haor, one night.', attrs: { maxlength: 100 } })),
    duration,
    length,
    el('div', { class: 'form-grid' },
      field({ name: 'boarding_point', label: 'Where do guests get on the boat?', optional: true, wide: true, value: value.boarding_point, attrs: { maxlength: 160 } })),
    choiceGroup({
      legend: 'Places you visit', name: 'destinations', selected: value.destinations,
      options: context.meta.destinations.map(d => ({ value: d.slug, label: d.name }))
    }),
    el('div', { class: 'form-grid' },
      text('itinerary', 'Plan for the trip', 'One step on each line, for example: 9 am, leave Anwarpur ghat', 5000, 6),
      field({ name: 'meal_plan', label: 'Meals', type: 'select', wide: true, value: value.meal_plan,
        options: context.meta.meal_plans.map(plan => ({ value: plan, label: MEAL_LABELS[plan] ?? plan })) }),
      text('meals_note', 'About the food', null, 500),
      text('activities', 'Things to do', null, 2000),
      text('inclusions', 'What the price includes', 'One on each line', 2000),
      text('exclusions', 'What the price does not include', 'One on each line', 2000),
      text('extra_charges', 'Other charges', null, 1000)),
    check('Show this trip to travellers', { name: 'published', checked: value.published }),
    el('div', { class: 'form-actions' }, saveButton('Save trip'),
      el('button', { class: 'btn btn--quiet', type: 'button', onClick: () => panel.cancel() }, 'Cancel')));

    const days = form.elements.days;
    const nights = form.elements.nights;
    duration.addEventListener('change', event => {
      [days.value, nights.value] = LENGTHS[event.target.value];
      length.hidden = event.target.value === 'day';
    });
    length.hidden = value.duration_type === 'day';
    await panel.open(trip?.id ?? 'new', trip ? `Edit ${trip.name}` : 'New trip', form);
  }

  async function remove(button, trip) {
    const sure = await confirmDialog({
      title: `Delete ${trip.name}?`,
      message: 'Its prices and departure dates are deleted with it. This cannot be undone.',
      confirmText: 'Delete trip',
      danger: true
    });
    if (!sure) return;
    setBusy(button, true);
    try {
      await call(`/api/operator/trips/${trip.id}`, { method: 'DELETE' });
      panel.closeIf(trip.id);
      await context.reload();
      draw();
      toast('Trip deleted', { tone: 'success' });
    } catch (error) {
      setBusy(button, false);
      toast(error.message, { tone: 'danger' });
    }
  }

  draw();
  host.replaceChildren(list, el('div', { class: 'btn-row' }, add), panel.host);
}
