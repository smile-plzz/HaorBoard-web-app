// Extras for the search forms on the home and catalogue pages. Both work without this file.
import { $, $$ } from '/js/ui.js';

const DEFAULTS = { basis: 'person', sort: 'recommended' };

// Leave empty and default fields out of the address, so a shared link stays short.
for (const form of $$('form[data-pub-search]')) {
  form.addEventListener('submit', () => {
    const skipped = Array.from(form.elements).filter(control => control.name && !control.disabled
      && (control.value === '' || control.value === DEFAULTS[control.name]));
    for (const control of skipped) control.disabled = true;
    // The browser has read the form by the time this runs, and Back must find it usable.
    setTimeout(() => { for (const control of skipped) control.disabled = false; });
  });
}

// Sorting submits on change, so its button is only needed without JavaScript.
const sortButton = $('[data-pub-sort-button]');
if (sortButton) sortButton.hidden = true;

// Say which unit the price limits are in as soon as the basis changes.
const basis = $('#f-basis');
basis?.addEventListener('change', () => {
  const unit = basis.selectedOptions[0].text.toLowerCase();
  for (const node of $$('[data-pub-unit]')) node.textContent = unit;
});
