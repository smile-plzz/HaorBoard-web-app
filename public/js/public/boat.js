// Puts the traveller's group size and date into the WhatsApp links. Without this file the
// links keep their [placeholders].
import { $, $$, formatDate } from '/js/ui.js';
import { whatsappMessage } from './message.js';

const form = $('[data-pub-wa]');
if (form) {
  const links = $$('a.btn--whatsapp[href^="https://wa.me/"]');
  const update = () => {
    const text = whatsappMessage({
      boat: form.dataset.boat,
      guests: form.elements.guests.value,
      date: formatDate(form.elements.date.value)
    });
    for (const link of links) link.href = `${link.href.split('?')[0]}?text=${encodeURIComponent(text)}`;
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', event => event.preventDefault());
  form.hidden = false;
  update(); // the browser may have kept earlier values after Back
}
