import { el, toast } from '/js/ui.js';
import { call, choiceGroup, field, formEl, saveButton } from '/js/portal/common.js';

const FACILITY_GROUPS = {
  comfort: 'Comfort', dining: 'Food and water', power: 'Power and internet', safety: 'Safety', service: 'Service'
};

const section = (title, ...children) => el('div', { class: 'form-section' },
  el('h3', {}, title), el('div', { class: 'form-grid' }, ...children));

const area = (boat, name, label, help, maxlength = 1000, rows = 3) =>
  field({ name, label, help, type: 'textarea', rows, wide: true, optional: true, value: boat[name], attrs: { maxlength } });

export function detailsStep(host, context) {
  const { boat, meta } = context;
  const groups = [...new Set(meta.facilities.map(f => f.category))];
  // One checkbox name across the groups, so the form sends one list.
  const facilities = groups.map(group => choiceGroup({
    legend: FACILITY_GROUPS[group] || group,
    name: 'facilities',
    selected: boat.facilities,
    options: meta.facilities.filter(f => f.category === group).map(f => ({ value: f.slug, label: f.name }))
  }));

  const form = formEl({
    class: 'panel',
    onSubmit: async values => {
      values.facilities ??= [];
      await call(`/api/operator/boats/${boat.id}`, { method: 'PATCH', body: values });
      await context.reload();
      toast('Details saved', { tone: 'success' });
    }
  },
  section('The boat',
    field({ name: 'name', label: 'Boat name', wide: true, value: boat.name, attrs: { maxlength: 100 } }),
    field({ name: 'tagline', label: 'One short line about the boat', optional: true, wide: true, value: boat.tagline, attrs: { maxlength: 160 } }),
    field({ name: 'location', label: 'Where the boat is', wide: true, value: boat.location, help: 'Needed before you can send it for review.', attrs: { maxlength: 160 } }),
    field({ name: 'category', label: 'Category', type: 'select', optional: true, value: boat.category,
      options: [{ value: '', label: 'Choose a category' }, ...meta.categories.map(c => ({ value: c.slug, label: c.name }))] }),
    field({ name: 'total_capacity', label: 'Most guests on board', type: 'number', optional: true, value: boat.total_capacity, attrs: { min: 1, max: 1000, inputmode: 'numeric' } }),
    field({ name: 'decks', label: 'Number of decks', type: 'number', optional: true, value: boat.decks, attrs: { min: 1, max: 10, inputmode: 'numeric' } }),
    field({ name: 'description', label: 'About the boat', type: 'textarea', rows: 6, wide: true, value: boat.description,
      help: 'Needed before you can send it for review.', attrs: { maxlength: 5000 } }),
    area(boat, 'highlights', 'Best things about the boat', 'One on each line, for example: Open rooftop with seats', 2500)),
  el('div', { class: 'form-section' }, el('h3', {}, 'Facilities'),
    el('p', { class: 'muted' }, 'Tick everything your boat has.'), el('div', { class: 'stack' }, facilities)),
  section('On board',
    area(boat, 'bathroom_info', 'Toilets and washing'),
    area(boat, 'dining_info', 'Food and dining')),
  section('Your rules',
    area(boat, 'child_policy', 'Children'),
    area(boat, 'extra_guest_policy', 'Extra guests'),
    area(boat, 'cancellation_policy', 'If a trip is cancelled')),
  section('Other',
    field({ name: 'source_url', label: 'Your own web page or social page', type: 'url', optional: true, wide: true,
      value: boat.source_url, help: 'Starts with https://', attrs: { maxlength: 500, inputmode: 'url' } }),
    field({ name: 'theme', label: 'Drawing colour', type: 'select', value: boat.theme,
      help: 'Used for the drawing shown until you add photos.',
      options: [{ value: 'blue', label: 'Blue' }, { value: 'green', label: 'Green' }, { value: 'gold', label: 'Gold' }] })),
  el('div', { class: 'form-actions form-actions--sticky' }, saveButton('Save details')));

  host.replaceChildren(form);
}
