// Loaded on every page. Wires the shared components and exports helpers for page modules.
// Import it exactly as '/js/ui.js' so the browser runs it only once. Reference: docs/DESIGN.md.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

let sequence = 0;
const nextId = prefix => `${prefix}-${++sequence}`;

/* ---------- DOM and formatting ---------- */
/** Builds an element. String children become text, never HTML, so user data is safe. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  let value;
  for (const [key, prop] of Object.entries(props || {})) {
    if (prop === undefined || prop === null || prop === false) continue;
    if (key === 'class') node.className = prop;
    else if (key === 'text') node.textContent = prop;
    else if (key === 'value') value = prop;
    else if (key === 'dataset') Object.assign(node.dataset, prop);
    else if (key === 'style') Object.assign(node.style, prop);
    else if (key.startsWith('on') && typeof prop === 'function') node.addEventListener(key.slice(2).toLowerCase(), prop);
    else if (prop === true && key in node) node[key] = true;
    else node.setAttribute(key, prop === true ? '' : prop);
  }
  node.append(...children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false));
  if (value !== undefined) node.value = value; // after children, so <select> options exist
  return node;
}

const amountFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const formatBDT = amount => `৳${amountFormat.format(amount)}`;

export function formatDate(value) {
  const date = new Date(`${String(value ?? '').slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

/** "৳4,500 per person". Never show an amount without its unit. */
export const priceText = price => (price ? `${formatBDT(price.amount)} ${price.unit || price.label || ''}`.trim() : '');

export const STATUS_LABELS = {
  draft: 'Draft',
  pending: 'Waiting for review',
  published: 'Published',
  rejected: 'Not approved',
  suspended: 'Suspended',
  archived: 'Archived'
};

export const statusBadge = status => el('span', {
  class: `badge badge--${Object.hasOwn(STATUS_LABELS, status) ? status : 'draft'}`,
  text: STATUS_LABELS[status] ?? status
});

export const loadingEl = (label = 'Loading') => el('div', { class: 'loading', role: 'status' },
  el('span', { class: 'spinner', 'aria-hidden': 'true' }), el('span', {}, `${label}…`));

/* ---------- Server requests ---------- */
export class ApiError extends Error {
  constructor(message, { status = 0, fields, code } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
    this.code = code;
  }
}

/** JSON request. A File or Blob body is sent raw (photo upload). Returns data, or null for 204. */
export async function api(path, { method = 'GET', body, signal } = {}) {
  const init = { method, signal, credentials: 'same-origin', headers: { accept: 'application/json' } };
  if (body instanceof Blob) {
    init.body = body;
    init.headers['content-type'] = body.type;
  } else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['content-type'] = 'application/json';
  }
  let response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('No connection. Check your internet and try again.', { code: 'offline' });
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(data?.error || 'Something went wrong. Please try again.', {
      status: response.status, fields: data?.fields, code: data?.code
    });
  }
  return data;
}

/* ---------- Toasts ---------- */
/** tone: 'info' | 'success' | 'danger'. */
export function toast(message, { tone = 'info', duration = tone === 'danger' ? 9000 : 5000 } = {}) {
  // A modal dialog covers the page, so the message has to live inside it.
  const host = $$('dialog[open]').filter(d => d.matches(':modal')).pop() || document.body;
  let region = $(':scope > .toast-region', host);
  if (!region) {
    region = el('div', { class: 'toast-region', role: 'status', 'aria-live': 'polite' });
    host.append(region);
  }
  let timer;
  const item = el('div', { class: `toast toast--${tone}` },
    el('p', { class: 'toast__message' }, message),
    el('button', { class: 'toast__close', type: 'button', 'aria-label': 'Dismiss message', onClick: () => item.remove() }, '×'));
  const start = () => { clearTimeout(timer); if (duration) timer = setTimeout(() => item.remove(), duration); };
  const stop = () => clearTimeout(timer);
  item.addEventListener('pointerenter', stop);
  item.addEventListener('pointerleave', start);
  item.addEventListener('focusin', stop);
  item.addEventListener('focusout', start);
  while (region.children.length >= 3) region.firstElementChild.remove();
  region.append(item);
  start();
  return item;
}

const FLASH_KEY = 'hb:flash';

/** Shows a toast on the next page load, for use just before location.assign(). */
export function flash(message, options = {}) {
  try { sessionStorage.setItem(FLASH_KEY, JSON.stringify({ message, options })); } catch { /* storage blocked */ }
}

/* ---------- Dialogs ---------- */
export function openDialog(dialog) {
  if (!dialog || dialog.open) return;
  const opener = document.activeElement;
  dialog.addEventListener('close', () => opener?.focus?.(), { once: true });
  dialog.showModal();
}

export const closeDialog = dialog => dialog?.close();

function runDialog({ title, message, confirmText, cancelText, danger, input }) {
  return new Promise(resolve => {
    const id = nextId('dialog');
    const opener = document.activeElement;
    let result = null;
    let control = null;
    let error = null;
    const body = el('div', { class: 'dialog__body' });
    if (message) body.append(el('p', { id: `${id}-message` }, message));
    if (input) {
      control = el(input.multiline ? 'textarea' : 'input', {
        class: input.multiline ? 'textarea' : 'input',
        id: `${id}-input`,
        maxlength: input.maxLength,
        'aria-describedby': `${id}-error`,
        value: input.value
      });
      error = el('p', { class: 'field__error', id: `${id}-error`, hidden: true });
      body.append(el('div', { class: 'field' },
        el('label', { class: 'field__label', for: `${id}-input` }, input.label), control, error));
    }
    const cancel = el('button', { class: 'btn btn--secondary', type: 'button', onClick: () => dialog.close() }, cancelText);
    const confirm = el('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, type: 'submit' }, confirmText);
    const form = el('form', {
      novalidate: 'novalidate',
      onSubmit: event => {
        event.preventDefault();
        if (control && input.required && !control.value.trim()) {
          error.textContent = 'Please fill this in.';
          error.hidden = false;
          control.setAttribute('aria-invalid', 'true');
          control.focus();
          return;
        }
        result = control ? control.value.trim() : true;
        dialog.close();
      }
    },
    el('div', { class: 'dialog__header' }, el('h2', { class: 'dialog__title', id: `${id}-title` }, title)),
    body,
    el('div', { class: 'dialog__actions' }, cancel, confirm));
    const dialog = el('dialog', {
      class: 'dialog',
      'aria-labelledby': `${id}-title`,
      'aria-describedby': message ? `${id}-message` : null
    }, form);
    dialog.addEventListener('close', () => {
      dialog.remove();
      opener?.focus?.();
      resolve(result);
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    (control || (danger ? cancel : confirm)).focus();
  });
}

/** Resolves true when confirmed, false on Cancel or Escape. */
export function confirmDialog({ title = 'Are you sure?', message = '', confirmText = 'Confirm', cancelText = 'Cancel', danger = false } = {}) {
  return runDialog({ title, message, confirmText, cancelText, danger }).then(result => result !== null);
}

/** Asks for text (for example a rejection reason). Resolves the string, or null when cancelled. */
export function promptDialog({ title, message = '', label = 'Your answer', value = '', confirmText = 'Save', cancelText = 'Cancel', danger = false, required = true, multiline = true, maxLength = 500 } = {}) {
  return runDialog({ title, message, confirmText, cancelText, danger, input: { label, value, required, multiline, maxLength } });
}

/* ---------- Forms ---------- */
export function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  if (busy) button.setAttribute('aria-busy', 'true');
  else button.removeAttribute('aria-busy');
}

/** Boxes with a value attribute collect into an array; boxes without one are true or false. */
export function formValues(form) {
  const values = {};
  for (const control of form.elements) {
    const { name, type } = control;
    if (!name || control.matches(':disabled') || ['submit', 'button', 'reset', 'file', 'fieldset'].includes(type)) continue;
    if (type === 'checkbox') {
      if (!control.hasAttribute('value')) values[name] = control.checked;
      else {
        values[name] ??= [];
        if (control.checked) values[name].push(control.value);
      }
    } else if (type === 'radio') {
      if (control.checked) values[name] = control.value;
    } else if (type === 'select-multiple') {
      values[name] = Array.from(control.selectedOptions, option => option.value);
    } else {
      values[name] = control.value;
    }
  }
  return values;
}

export function clearFieldErrors(form) {
  for (const field of $$('.field.is-invalid', form)) field.classList.remove('is-invalid');
  for (const control of $$('[aria-invalid]', form)) control.removeAttribute('aria-invalid');
  for (const error of $$('.field__error, [data-form-error]', form)) {
    error.textContent = '';
    error.hidden = true;
  }
}

/** Shows API errors beside their inputs; the rest goes to [data-form-error] or a toast. */
export function setFieldErrors(form, fields = {}, message = '') {
  clearFieldErrors(form);
  const unplaced = [];
  let first = null;
  for (const [name, text] of Object.entries(fields || {})) {
    const found = form.elements.namedItem(name);
    const control = found instanceof RadioNodeList ? found[0] : found;
    const field = control?.closest('.field, fieldset');
    if (!field) { unplaced.push(text); continue; }
    let error = $('.field__error', field);
    if (!error) {
      error = el('p', { class: 'field__error' });
      field.append(error);
    }
    error.id ||= nextId('error');
    error.textContent = text;
    error.hidden = false;
    field.classList.add('is-invalid');
    control.setAttribute('aria-invalid', 'true');
    const described = new Set((control.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
    control.setAttribute('aria-describedby', [...described.add(error.id)].join(' '));
    first ||= control;
  }
  const summary = [message, ...unplaced].filter(Boolean).join(' ');
  const box = $('[data-form-error]', form);
  if (box) {
    box.textContent = summary;
    box.hidden = !summary;
  } else if (summary) {
    toast(summary, { tone: 'danger' });
  }
  if (first) reveal(first).focus();
  else if (box && summary) box.scrollIntoView({ block: 'nearest' });
}

// Opens whatever tab or <details> hides an element.
function reveal(element) {
  const panel = element.closest('[role="tabpanel"][hidden]');
  if (panel) {
    const tab = $(`[role="tab"][aria-controls="${CSS.escape(panel.id)}"]`);
    if (tab) userSelectTab(tab);
  }
  for (let details = element.closest('details'); details; details = details.parentElement.closest('details')) details.open = true;
  return element;
}

/**
 * Submits a form through JavaScript: clears errors, shows a busy button, shows API errors.
 * handler receives (values, form, submitter).
 */
export function handleForm(form, handler) {
  let running = false;
  form.noValidate = true;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (running) return;
    clearFieldErrors(form);
    const submitter = event.submitter || $('[type="submit"]', form);
    const values = formValues(form);
    running = true;
    setBusy(submitter, true);
    try {
      await handler(values, form, submitter);
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      setFieldErrors(form, error.fields, error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
    } finally {
      running = false;
      setBusy(submitter, false);
    }
  });
}

/* ---------- Tabs ---------- */
export function selectTab(tab, { focus = false } = {}) {
  const list = tab.closest('[role="tablist"]');
  for (const other of $$('[role="tab"]', list)) {
    const selected = other === tab;
    other.setAttribute('aria-selected', String(selected));
    other.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(other.getAttribute('aria-controls'));
    if (panel) panel.hidden = !selected;
  }
  if (focus) tab.focus();
  tab.dispatchEvent(new CustomEvent('tabchange', { bubbles: true, detail: { id: tab.getAttribute('aria-controls') } }));
}

function userSelectTab(tab, options) {
  selectTab(tab, options);
  if (tab.closest('[data-tabs]')?.hasAttribute('data-tabs-hash')) {
    history.replaceState(history.state, '', `#${tab.getAttribute('aria-controls')}`);
  }
}

/** Call again after inserting tabs with JavaScript. */
export function initTabs(root = document) {
  const groups = root.matches?.('[data-tabs]') ? [root] : $$('[data-tabs]', root);
  for (const group of groups) {
    const tabs = $$('[role="tab"]', group);
    if (!tabs.length) continue;
    const linked = group.hasAttribute('data-tabs-hash') && tabs.find(t => `#${t.getAttribute('aria-controls')}` === location.hash);
    selectTab(linked || tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs[0]);
  }
}

/* ---------- Lightbox ---------- */
function openLightbox(link) {
  const links = $$('a[data-lightbox]', link.closest('[data-lightbox-group], .gallery') || document);
  let index = links.indexOf(link);
  const image = el('img', { alt: '' });
  const title = el('h2', { class: 'dialog__title', id: nextId('lightbox'), 'aria-live': 'polite' });
  const show = step => {
    index = (index + step + links.length) % links.length;
    const item = links[index];
    const caption = item.dataset.caption || $('img', item)?.alt || 'Photo';
    image.src = item.href;
    image.alt = caption;
    title.textContent = links.length > 1 ? `${caption} (${index + 1} of ${links.length})` : caption;
  };
  const button = (text, step) => el('button', { class: 'btn btn--accent', type: 'button', onClick: () => show(step) }, text);
  const dialog = el('dialog', { class: 'dialog dialog--lightbox', 'aria-labelledby': title.id },
    el('div', { class: 'dialog__header' }, title,
      el('button', { class: 'dialog__close', type: 'button', 'aria-label': 'Close photo', onClick: () => dialog.close() }, '×')),
    el('div', { class: 'dialog__body' }, image),
    links.length > 1 ? el('div', { class: 'dialog__actions' }, button('Previous', -1), button('Next', 1)) : null);
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(-1);
    if (event.key === 'ArrowRight') show(1);
  });
  dialog.addEventListener('close', () => { dialog.remove(); link.focus(); }, { once: true });
  show(0);
  document.body.append(dialog);
  dialog.showModal();
}

/* ---------- Page-wide behaviour ---------- */
function toggle(button, open) {
  const target = document.getElementById(button.getAttribute('aria-controls'));
  if (!target) return;
  const next = target.classList.toggle('is-open', open);
  button.setAttribute('aria-expanded', String(next));
}

document.addEventListener('click', event => {
  if (event.defaultPrevented || !(event.target instanceof Element)) return;
  const hit = selector => event.target.closest(selector);
  let node;

  if ((node = hit('a[data-contact][data-slug]'))) {
    // Counting must never delay or block the call itself.
    fetch(`/api/boats/${encodeURIComponent(node.dataset.slug)}/contact`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: node.dataset.contact }),
      keepalive: true
    }).catch(() => {});
    return;
  }
  if ((node = hit('a[data-lightbox]'))) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    openLightbox(node);
    return;
  }
  if ((node = hit('[data-nav-toggle], [data-toggle]'))) toggle(node);
  else if ((node = hit('[role="tablist"] [role="tab"]'))) userSelectTab(node);
  else if ((node = hit('[data-dialog-open]'))) openDialog(document.getElementById(node.dataset.dialogOpen));
  else if ((node = hit('[data-dialog-close]'))) closeDialog(node.closest('dialog'));
  else if ((node = hit('[data-dismiss]'))) node.closest('.alert')?.remove();
});

document.addEventListener('keydown', event => {
  if (!(event.target instanceof Element)) return;
  const tab = event.target.closest('[role="tablist"] [role="tab"]');
  if (tab) {
    const tabs = $$('[role="tab"]', tab.closest('[role="tablist"]'));
    const at = tabs.indexOf(tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    userSelectTab(tabs[(to + tabs.length) % tabs.length], { focus: true });
  } else if (event.key === 'Escape') {
    const button = $('[data-nav-toggle][aria-expanded="true"]');
    if (button) {
      toggle(button, false);
      button.focus();
    }
  }
});

document.addEventListener('change', event => {
  if (event.target instanceof Element && event.target.matches('[data-autosubmit]')) event.target.form?.requestSubmit();
});

initTabs();

try {
  const pending = sessionStorage.getItem(FLASH_KEY);
  if (pending) {
    sessionStorage.removeItem(FLASH_KEY);
    const { message, options } = JSON.parse(pending);
    // Wait a moment so screen readers have registered the live region.
    setTimeout(() => toast(message, options), 200);
  }
} catch { /* storage blocked */ }
