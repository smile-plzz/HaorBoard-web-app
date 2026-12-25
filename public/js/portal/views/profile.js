import { el, toast } from '/js/ui.js';
import {
  call, check, field, formEl, formatPhone, localPhone, pageTitle, passwordForm, saveButton
} from '/js/portal/common.js';

export async function profile(page) {
  const [operator, account] = await Promise.all([call('/api/operator/profile'), call('/api/auth/me')]);
  const same = Boolean(operator.contact_phone) && operator.contact_phone === operator.whatsapp;
  const sameBox = check('WhatsApp is the same as my contact number', { name: 'same_whatsapp', checked: same });

  const form = formEl({
    class: 'panel',
    onSubmit: async values => {
      const { same_whatsapp: sameNumber, ...body } = values;
      if (sameNumber) body.whatsapp = body.contact_phone;
      const saved = await call('/api/operator/profile', { method: 'PATCH', body });
      form.elements.contact_phone.value = localPhone(saved.contact_phone);
      form.elements.whatsapp.value = localPhone(saved.whatsapp);
      toast('Profile saved', { tone: 'success' });
    }
  },
  el('div', { class: 'form-grid' },
    field({ name: 'name', label: 'Your name', value: operator.name, attrs: { autocomplete: 'name', maxlength: 80 } }),
    field({ name: 'business_name', label: 'Business name', value: operator.business_name,
      help: 'Travellers see this.', attrs: { maxlength: 100 } }),
    field({ name: 'description', label: 'About your business', type: 'textarea', optional: true, wide: true,
      value: operator.description, help: 'Travellers see this.', attrs: { maxlength: 2000 } }),
    field({ name: 'contact_phone', label: 'Contact number for travellers', type: 'tel', wide: true,
      value: localPhone(operator.contact_phone), help: 'The Call button on your listing rings this number.',
      attrs: { inputmode: 'tel' } })),
  sameBox,
  el('div', { class: 'form-grid' },
    field({ name: 'whatsapp', label: 'WhatsApp number', type: 'tel', optional: true, wide: true,
      value: localPhone(operator.whatsapp), attrs: { inputmode: 'tel' } }),
    field({ name: 'email', label: 'Email', type: 'email', optional: true, wide: true, value: operator.email,
      attrs: { autocomplete: 'email', maxlength: 254 } }),
    field({ name: 'address', label: 'Your address', type: 'textarea', rows: 2, wide: true, value: operator.address,
      help: 'Only HaorBoard administrators see this.', attrs: { maxlength: 300 } }),
    field({ name: 'operating_location', label: 'Where your boat operates from', wide: true,
      value: operator.operating_location, help: 'Travellers see this.', attrs: { maxlength: 120 } })),
  el('div', { class: 'form-actions' }, saveButton('Save profile')));

  const whatsappField = form.elements.whatsapp.closest('.field');
  const sync = () => { whatsappField.hidden = sameBox.querySelector('input').checked; };
  sameBox.addEventListener('change', sync);
  sync();

  page.replaceChildren(
    pageTitle('My profile', { lede: 'These details belong to you and your business, not to one boat.' }),
    form,
    el('section', { class: 'portal-section panel' },
      el('h2', { class: 'panel__title' }, 'Password'),
      el('p', { class: 'muted' }, `You sign in with ${formatPhone(account.user?.phone)}.`),
      passwordForm()));
}
