// Shared by the operator portal and the administrator area.
// Everything is built with el(), so text typed by operators is never read as HTML.
import { $, ApiError, api, confirmDialog, el, handleForm, loadingEl, toast } from '/js/ui.js';

export { confirmDialog };

/* ---------- Server ---------- */
function showSignedOut() {
  const host = $('.portal-app');
  if (!host || $('#portal-signed-out')) return;
  host.prepend(el('div', { id: 'portal-signed-out', class: 'alert alert--warning portal-signed-out', role: 'alert' },
    el('div', { class: 'alert__content' },
      el('strong', { class: 'alert__title' }, 'You have been signed out'),
      el('p', {}, 'Sign in again in a new tab, then come back here and try again. What you typed is still on this page.')),
    el('a', { class: 'btn btn--primary', href: '/login', target: '_blank', rel: 'noopener' }, 'Sign in (new tab)')));
}

/** api() plus the two cases every signed-in screen has to handle. */
export async function call(path, options) {
  try {
    const data = await api(path, options);
    $('#portal-signed-out')?.remove();
    return data;
  } catch (error) {
    if (error.status === 401) showSignedOut();
    if (error.code === 'password_change_required') location.assign('/login');
    throw error;
  }
}

let metaRequest;
export function getMeta() {
  metaRequest ??= call('/api/meta').catch(error => {
    metaRequest = null;
    throw error;
  });
  return metaRequest;
}

export function wireSignOut() {
  document.addEventListener('click', async event => {
    const button = event.target instanceof Element && event.target.closest('[data-sign-out]');
    if (!button) return;
    if (hasUnsaved() && !await confirmDiscard()) return;
    try {
      await api('/api/auth/logout', { method: 'POST' });
      forgetUnsaved();
      location.assign('/');
    } catch (error) {
      toast(error.message, { tone: 'danger' });
    }
  });
}

/* ---------- Unsaved text ---------- */
const tracked = new Set();

/** Marks a form as changed once someone types in it. Returns a function that marks it saved. */
export function watchForm(node) {
  const entry = { node, dirty: false };
  const mark = () => { entry.dirty = true; };
  node.addEventListener('input', mark);
  node.addEventListener('change', mark);
  tracked.add(entry);
  return () => { entry.dirty = false; };
}

export function watch(node, isDirty) {
  tracked.add({ node, get dirty() { return isDirty(); } });
}

export function hasUnsaved(root) {
  return [...tracked].some(entry => entry.node.isConnected && (!root || root.contains(entry.node)) && entry.dirty);
}

export const forgetUnsaved = () => tracked.clear();

export const confirmDiscard = () => confirmDialog({
  title: 'Leave without saving?',
  message: 'What you added here has not been saved.',
  confirmText: 'Leave without saving',
  cancelText: 'Stay here',
  danger: true
});

window.addEventListener('beforeunload', event => {
  if (!hasUnsaved()) return;
  event.preventDefault();
  event.returnValue = '';
});

/* ---------- Hash routing ---------- */
/** routes: [{ pattern: RegExp, nav: '#/boats', view(page, { params, query, refresh }) }] */
export function startRouter(host, routes) {
  const current = () => (location.hash.startsWith('#/') ? location.hash : '#/');
  let shown = current();
  let shownPath = null;

  async function render(hash, moveFocus) {
    const [path, search = ''] = hash.slice(1).split('?');
    let params = [];
    const route = routes.find(candidate => {
      const match = candidate.pattern.exec(path);
      if (match) params = match.slice(1);
      return match;
    });
    for (const link of document.querySelectorAll('.portal-bar a.tabs__tab')) {
      if (link.getAttribute('href') === route?.nav) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const samePath = path === shownPath;
    shownPath = path;
    const page = el('div', { class: 'portal-page' }, loadingEl());
    host.replaceChildren(page);
    // After an action the screen is drawn again; keyboard users stay at its heading.
    const refresh = async () => {
      await render(hash, false);
      const heading = host.querySelector('h1');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    };
    try {
      if (!route) {
        page.replaceChildren(pageTitle('Page not found'),
          el('p', {}, el('a', { class: 'btn btn--primary', href: '#/' }, 'Go to the start')));
      } else {
        await route.view(page, { params, query: new URLSearchParams(search), refresh });
      }
    } catch (error) {
      if (!error.status && error.name !== 'ApiError') console.error(error);
      page.replaceChildren(pageTitle(error.status === 404 ? 'Not found' : 'This screen could not load'),
        errorState(error, refresh));
    }
    if (moveFocus && !samePath && page.isConnected) {
      const heading = page.querySelector('[data-focus]') || page.querySelector('h1');
      if (heading) {
        window.scrollTo({ top: 0, behavior: 'instant' });
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    }
  }

  window.addEventListener('hashchange', async () => {
    if (!location.hash.startsWith('#/') && location.hash) {
      history.replaceState(history.state, '', shown); // the "Skip to content" link
      return;
    }
    const next = current();
    if (next === shown) return;
    if (hasUnsaved(host)) {
      history.replaceState(history.state, '', shown);
      if (!await confirmDiscard()) return;
      history.pushState(null, '', next);
    }
    shown = next;
    forgetUnsaved();
    await render(next, true);
  });

  return render(shown, false);
}

/* ---------- Page pieces ---------- */
export function pageTitle(title, { eyebrow, lede, actions } = {}) {
  return el('header', { class: 'page-header' },
    eyebrow && el('p', { class: 'eyebrow' }, eyebrow),
    el('h1', {}, title),
    lede && el('p', { class: 'lede' }, lede),
    actions && el('div', { class: 'page-header__actions' }, actions));
}

export function alertEl(tone, title, message, actions) {
  return el('div', { class: `alert alert--${tone}`, role: tone === 'danger' ? 'alert' : null },
    el('div', { class: 'alert__content' },
      title && el('strong', { class: 'alert__title' }, title),
      message && el('p', { class: 'pre-line' }, message)),
    actions && el('div', { class: 'btn-row' }, actions));
}

export function errorState(error, retry) {
  const message = error.name === 'ApiError' ? error.message : 'Something went wrong. Please try again.';
  return alertEl('danger', null, message,
    retry && el('button', { class: 'btn btn--secondary', type: 'button', onClick: retry }, 'Try again'));
}

export function emptyEl(title, message, actions) {
  return el('div', { class: 'empty-state' },
    el('img', { class: 'empty-state__art', src: '/img/empty-boat.svg', alt: '', width: 240, height: 150 }),
    el('h2', { class: 'empty-state__title' }, title),
    message && el('p', {}, message),
    actions && el('div', { class: 'btn-row' }, actions));
}

export function statEl(label, value, { hint, href } = {}) {
  return el('li', { class: 'stat' },
    el('span', { class: 'stat__value' }, String(value)),
    el('span', { class: 'stat__label' }, href ? el('a', { class: 'stat__link', href }, label) : label),
    hint && el('span', { class: 'stat__hint' }, hint));
}

/** columns: ['Boat', 'Status']. rows: arrays of cells in the same order. Stacks into cards on phones. */
export function tableEl(columns, rows) {
  return el('div', { class: 'table-wrap' }, el('table', { class: 'table table--stack', role: 'table' },
    el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' },
      columns.map(label => el('th', { role: 'columnheader', scope: 'col' }, label)))),
    el('tbody', { role: 'rowgroup' }, rows.map(cells => el('tr', { role: 'row' }, cells.map((cell, i) =>
      el(i ? 'td' : 'th', { role: i ? 'cell' : 'rowheader', scope: i ? null : 'row', 'data-label': columns[i] },
        el('span', { class: 'portal-cell' }, cell))))))));
}

export function pager(page, pages, hrefFor) {
  if (!(pages > 1)) return null;
  const step = (to, text) => el('li', {}, to >= 1 && to <= pages
    ? el('a', { class: 'pagination__link', href: hrefFor(to) }, text)
    : el('span', { class: 'pagination__link', 'aria-disabled': 'true' }, text));
  return el('nav', { class: 'pagination', 'aria-label': 'Pages' }, el('ul', {},
    step(page - 1, 'Previous'),
    el('li', { class: 'pagination__gap' }, `Page ${page} of ${pages}`),
    step(page + 1, 'Next')));
}

/** pairs: [[term, value]]. Empty values show as "Not given"; line breaks are kept. */
export function detailList(pairs) {
  return el('dl', { class: 'dl' }, pairs.map(([term, value]) => [
    el('dt', {}, term),
    el('dd', { class: 'pre-line portal-break' },
      value === null || value === undefined || value === '' ? 'Not given' : value instanceof Node ? value : String(value))
  ]));
}

/* ---------- Forms ---------- */
let sequence = 0;
export const uid = name => `p-${name}-${++sequence}`;

export function field({ name, label, type = 'text', value = '', help, optional, options = [], rows = 4, prefix, wide, attrs = {} }) {
  const id = uid(name);
  const describedBy = [help && `${id}-help`, `${id}-error`].filter(Boolean).join(' ');
  const props = { id, name, 'aria-describedby': describedBy, ...attrs, value: value ?? '' };
  let control;
  if (type === 'textarea') control = el('textarea', { class: 'textarea', rows, ...props });
  else if (type === 'select') {
    control = el('select', { class: 'select', ...props, value: String(value ?? '') },
      options.map(option => el('option', { value: String(option.value) }, option.label)));
  } else control = el('input', { class: 'input', type, ...props });
  return el('div', { class: `field${wide ? ' field--wide' : ''}` },
    el('label', { class: 'field__label', for: id }, label,
      optional && [' ', el('span', { class: 'field__optional' }, '(optional)')]),
    help && el('p', { class: 'field__help', id: `${id}-help` }, help),
    prefix ? el('div', { class: 'input-affix' }, el('span', { class: 'input-affix__prefix', 'aria-hidden': 'true' }, prefix), control) : control,
    el('p', { class: 'field__error', id: `${id}-error`, hidden: true }));
}

export function check(label, { name, value, checked = false, help, type = 'checkbox', disabled, attrs = {} } = {}) {
  return el('label', { class: 'check' },
    el('input', { type, name, checked, disabled, ...attrs, value }),
    el('span', {}, label, help && el('span', { class: 'check__help' }, help)));
}

/** options: [{ value, label, help, disabled }]. `selected` is an array, or one value for radios. */
export function choiceGroup({ legend, name, options, selected = [], help, type = 'checkbox', wide = true }) {
  const chosen = new Set([selected].flat().map(String));
  const helpId = help ? uid(`${name}-help`) : null;
  return el('fieldset', { class: `field${wide ? ' field--wide' : ''}`, 'aria-describedby': helpId },
    el('legend', { class: 'fieldset__legend' }, legend),
    help && el('p', { class: 'field__help', id: helpId }, help),
    el('div', { class: 'check-group' }, options.map(option => check(option.label, {
      name, type, value: option.value, help: option.help, disabled: option.disabled,
      checked: chosen.has(String(option.value))
    }))),
    el('p', { class: 'field__error', hidden: true }));
}

export const saveButton = (label = 'Save') => el('button', { class: 'btn btn--primary', type: 'submit' }, label);

/**
 * A form that reports API errors beside its fields and keeps what was typed when saving fails.
 * onSubmit receives (values, form). Set watched: false for search and filter forms.
 */
export function formEl({ class: extra = '', watched = true, onSubmit }, ...children) {
  const form = el('form', { class: `form ${extra}`.trim(), method: 'post', novalidate: true },
    el('p', { class: 'alert alert--danger', 'data-form-error': '', role: 'alert', hidden: true }),
    ...children);
  const saved = watched ? watchForm(form) : () => {};
  handleForm(form, async values => {
    await onSubmit(values, form);
    saved();
  });
  return form;
}

/**
 * One editing panel at a time, below a list. Opening another one, or closing it, asks first
 * when something has not been saved.
 */
export function createPanel() {
  const host = el('div', { class: 'portal-panel-host' });
  let opener = null;
  let openFor = null;
  const panel = {
    host,
    /** `key` says which record the panel edits, so deleting another one leaves it alone. */
    async open(key, title, ...content) {
      const trigger = document.activeElement;
      if (hasUnsaved(host) && !await confirmDiscard()) return false;
      opener = trigger;
      openFor = key;
      const heading = el('h3', { class: 'panel__title', tabindex: -1 }, title);
      const node = el('section', { class: 'panel portal-panel' },
        el('div', { class: 'panel__header' }, heading,
          el('button', { class: 'btn btn--quiet btn--sm', type: 'button', onClick: () => panel.cancel() }, 'Close')),
        content);
      host.replaceChildren(node);
      node.scrollIntoView({ block: 'start' });
      heading.focus({ preventScroll: true });
      return node;
    },
    close() {
      host.replaceChildren();
      if (opener?.isConnected) opener.focus();
    },
    closeIf(key) {
      if (openFor === key) host.replaceChildren();
    },
    async cancel() {
      if (hasUnsaved(host) && !await confirmDiscard()) return;
      panel.close();
    }
  };
  return panel;
}

/** Change-password form for someone who is already signed in. */
export function passwordForm() {
  const password = (name, label, autocomplete, help) => field({
    name, label, type: 'password', help, wide: true, attrs: { autocomplete, maxlength: 200 }
  });
  const form = formEl({
    onSubmit: async values => {
      if (values.new_password !== values.repeat_password) {
        throw new ApiError('The two new passwords are different.',
          { fields: { repeat_password: 'Type the same new password again' } });
      }
      await call('/api/auth/password', {
        method: 'POST', body: { current_password: values.current_password, new_password: values.new_password }
      });
      form.reset();
      toast('Password changed', { tone: 'success' });
    }
  },
  el('div', { class: 'form-grid' },
    password('current_password', 'Current password', 'current-password'),
    password('new_password', 'New password', 'new-password', 'At least 8 characters.'),
    password('repeat_password', 'New password again', 'new-password')),
  el('div', { class: 'form-actions' }, saveButton('Change password')));
  return form;
}

/* ---------- Formatting ---------- */
const zone = 'Asia/Dhaka';
const todayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' });
const whenFormat = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

export const dhakaToday = () => todayFormat.format(new Date());
export const formatDay = ms => (ms ? dayFormat.format(new Date(ms)) : '');
export const formatWhen = ms => (ms ? whenFormat.format(new Date(ms)) : '');
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function formatPhone(phone) {
  const match = /^\+880(\d{4})(\d{6})$/.exec(phone || '');
  return match ? `+880 ${match[1]}-${match[2]}` : String(phone || '');
}

/** Numbers are stored as +8801…; show Bangladeshi ones the way people type them. */
export const localPhone = phone => String(phone || '').replace(/^\+88(?=01)/, '');

export function safeUrl(value) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol) ? String(value) : '';
  } catch {
    return '';
  }
}

export function durationText({ duration_type: type, days, nights }) {
  if (type === 'day' || !nights) return 'Day trip';
  return `${plural(days, 'day')}, ${plural(nights, 'night')}`;
}

export const MEAL_LABELS = {
  unspecified: 'Not stated', none: 'No meals', partial: 'Some meals', full: 'All meals'
};
