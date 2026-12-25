// Operator directory: suspend, reactivate and temporary passwords.
import { el, openDialog, promptDialog, setBusy, toast } from '/js/ui.js';
import {
  call, confirmDialog, emptyEl, field, formEl, formatDay, formatPhone, localPhone, pageTitle, pager, plural, tableEl, uid
} from '/js/portal/common.js';

const href = params => `#/operators${params.size ? `?${params}` : ''}`;

/** The password is shown here and nowhere else. */
function showPassword(user, password) {
  const id = uid('temporary-password');
  const input = el('input', { class: 'input portal-secret', id, readonly: true, value: password, autocomplete: 'off', spellcheck: 'false' });
  const copied = el('p', { class: 'field__help', role: 'status' });
  const dialog = el('dialog', { class: 'dialog', 'aria-labelledby': `${id}-title` },
    el('div', { class: 'dialog__header' }, el('h2', { class: 'dialog__title', id: `${id}-title` }, 'Temporary password')),
    el('div', { class: 'dialog__body' },
      el('p', {}, `For ${user.name}, sign-in number ${formatPhone(user.phone)}.`),
      el('div', { class: 'field' }, el('label', { class: 'field__label', for: id }, 'Password'), input, copied),
      el('p', {}, 'Write it down or copy it now. It is shown only once. The operator must choose a new password at the next sign-in.')),
    el('div', { class: 'dialog__actions' },
      el('button', {
        class: 'btn btn--secondary', type: 'button',
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(password);
            copied.textContent = 'Copied.';
          } catch {
            input.select();
            copied.textContent = 'Select the password and copy it.';
          }
        }
      }, 'Copy'),
      el('button', { class: 'btn btn--primary', type: 'button', onClick: () => dialog.close() }, 'I have noted it')));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  openDialog(dialog);
}

export async function operators(page, { query, refresh }) {
  const data = await call(`/api/admin/users?${query}`);

  async function setStatus(button, user, status) {
    let reason = '';
    if (status === 'suspended') {
      reason = await promptDialog({
        title: `Suspend ${user.name}?`,
        message: 'They are signed out and cannot sign in, and travellers stop seeing all their listings.',
        label: 'Reason (optional, kept in the activity log)',
        required: false,
        danger: true,
        confirmText: 'Suspend account'
      });
      if (reason === null) return;
    } else if (!await confirmDialog({ title: `Reactivate ${user.name}?`, message: 'They can sign in again and their published listings are shown again.', confirmText: 'Reactivate' })) {
      return;
    }
    setBusy(button, true);
    try {
      await call(`/api/admin/users/${user.id}/status`, { method: 'POST', body: { status, reason } });
      toast(status === 'suspended' ? 'Account suspended' : 'Account reactivated', { tone: 'success' });
    } catch (error) {
      toast(error.message, { tone: 'danger' });
    }
    await refresh();
  }

  async function reset(button, user) {
    const sure = await confirmDialog({
      title: 'Make a temporary password?',
      message: `The current password of ${user.name} stops working and they are signed out. Check that you are really talking to this person.`,
      confirmText: 'Make temporary password',
      danger: true
    });
    if (!sure) return;
    setBusy(button, true);
    try {
      const { temporary_password: password } = await call(`/api/admin/users/${user.id}/reset-password`, { method: 'POST' });
      showPassword(user, password);
    } catch (error) {
      toast(error.message, { tone: 'danger' });
    }
    setBusy(button, false);
  }

  const form = formEl({
    class: 'panel portal-filters',
    watched: false,
    onSubmit: values => {
      const next = new URLSearchParams();
      if (values.q.trim()) next.set('q', values.q.trim());
      const target = href(next);
      if (location.hash === target) return refresh();
      location.hash = target;
    }
  },
  field({ name: 'q', label: 'Search name, business, phone or email', type: 'search', value: query.get('q') ?? '', attrs: { maxlength: 80 } }),
  el('div', { class: 'form-actions' },
    el('button', { class: 'btn btn--primary', type: 'submit' }, 'Search'),
    el('a', { class: 'btn btn--quiet', href: '#/operators' }, 'Clear')));

  const item = user => {
    const suspended = user.status === 'suspended';
    return el('li', { class: 'panel portal-item' },
      el('div', { class: 'portal-item__main' },
        el('h2', { class: 'portal-item__title' }, user.name),
        el('p', { class: 'portal-item__meta' },
          el('span', { class: `badge badge--${suspended ? 'suspended' : 'published'}` }, suspended ? 'Suspended' : 'Active'),
          ` ${user.business_name ?? ''}`),
        el('p', { class: 'portal-item__meta' },
          el('a', { href: `tel:${user.phone}` }, localPhone(user.phone)),
          user.email ? [' · ', el('a', { href: `mailto:${user.email}` }, user.email)] : ''),
        el('p', { class: 'portal-item__meta' }, [user.operating_location, user.address].filter(Boolean).join(' · ')),
        el('p', { class: 'portal-item__meta' },
          user.boats && user.business_name
            ? el('a', { href: `#/listings?${new URLSearchParams({ q: user.business_name })}` }, plural(user.boats, 'boat'))
            : plural(user.boats, 'boat'),
          ` · Joined ${formatDay(user.created_at)}`),
        el('div', { class: 'btn-row' },
          suspended
            ? el('button', { class: 'btn btn--primary btn--sm', type: 'button', onClick: event => setStatus(event.currentTarget, user, 'active') }, 'Reactivate')
            : el('button', { class: 'btn btn--danger btn--sm', type: 'button', onClick: event => setStatus(event.currentTarget, user, 'suspended') }, 'Suspend'),
          el('button', { class: 'btn btn--secondary btn--sm', type: 'button', onClick: event => reset(event.currentTarget, user) }, 'Temporary password'))));
  };

  const pageLink = number => {
    const next = new URLSearchParams(query);
    next.set('page', number);
    return href(next);
  };

  page.replaceChildren(
    pageTitle('Operators'),
    form,
    el('p', { class: 'muted mt-md', role: 'status' }, plural(data.total, 'operator')),
    data.items.length ? el('ul', { class: 'portal-list' }, data.items.map(item)) : emptyEl('No operators match', 'Try another search.'),
    pager(data.page, data.pages, pageLink) ?? '');
}
