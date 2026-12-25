# HaorBoard design system

Deep water, monsoon sky, varnished wooden boats and the Meghalaya hills. Mobile first, plain words, large targets:
many operators use a small phone and are not technical.

## Rules for page authors

1. `layout()` provides the skip link, header, `<main id="main">`, footer and toast region. **Do not add your own `<main>`.**
2. No `style=""`, `<style>`, inline scripts or `on…=` attributes (CSP). Use the utility classes; `element.style.x` from JS is fine.
3. Each page has one `<h1>`. Wrap content in `.container`; `<main>` has no padding of its own.
4. Do not restyle the classes below in `public.css` / `portal.css`. Prefix your own (`pub-…`, `portal-…`).
5. Every amount is printed with its unit (`priceTag`). Never compare different bases.
6. HaorBoard is not a booking system. Never write book, reserve, availability, seats left, checkout or pay. Say
   "Call the operator", "Message on WhatsApp", "Advertised departure". Never say "verified".
7. `ui.js` already counts Call and WhatsApp taps. **Do not POST `/api/boats/:slug/contact` yourself.**
8. Import as `from '/js/ui.js'` (no query string), so it runs once.
9. `.btn--call` draws a phone icon and `.btn--whatsapp` a chat icon. For a plain marigold button use `.btn--accent`.

## Page shell

```js
import { layout } from '../layout.js';
ctx.html(200, layout({
  title: 'Boats',            // " · HaorBoard" is appended if absent
  description, canonical, ogImage, jsonLd, noindex,
  user: ctx.user,            // header shows "Sign in" or "Dashboard" (/operator, admin: /admin)
  active: 'boats',           // home | boats | how | owners
  styles: ['/css/public.css'],
  scripts: ['/js/public/catalog.js'],   // loaded as modules after /js/ui.js
  body: html`<div class="container">…</div>`
}));
```

`errorPage(status, message)` in `src/views/error.js` renders the friendly error page.

## Tokens (`tokens.css`)

Use role tokens in page CSS: `--color-bg --color-surface --color-surface-alt --color-surface-warm --color-ink
--color-ink-soft --color-ink-inverse --color-ink-inverse-soft --color-line --color-line-strong --color-link
--color-primary --color-primary-hover --color-accent --color-focus`.

| Group | Tokens |
| --- | --- |
| Scales | `--water-50/100/300/600/700/800/900`, `--sky-50/200`, `--hill-500/700`, `--wood-100/600/700`, `--sun-100/200/300/800`, `--reed-100/700`, `--danger-100/700/800`, `--whatsapp-700/800` |
| Type | `--font-display` (Fraunces), `--font-body` (Hind Siliguri), both with Bangla fallbacks; `--step--2 … --step-5`; `--leading-tight --leading-body` |
| Space | `--space-1 … --space-9` (4px to 96px), `--gutter` |
| Shape | `--radius-sm/md/lg/pill`, `--shadow-sm/md/lg` |
| Sizes | `--touch` (44px), `--width-page`, `--width-narrow` |

Breakpoints: `40em` (two form columns), `53.74em` (menu collapses below), `56.25em` (sidebars; contact bar hides).

## Layout and text

```html
<section class="section section--tinted"><div class="container">…</div></section>
<div class="container container--narrow">narrow reading or form column</div>
<div class="stack stack--lg">vertical rhythm</div>
<div class="cluster cluster--between">wrapping row</div>
<div class="grid grid--3"><article>…</article></div>
<div class="split"><aside>filters or side panel</aside><div>results</div></div>
<div class="split split--aside-right"><div>detail</div><aside><div class="panel split__sticky">contact</div></aside></div>
```

| Class | Use |
| --- | --- |
| `.section`, `--tight`, `--tinted`, `--warm`, `--dark` | Vertical padding and band colour |
| `.container`, `--narrow` | Page width and gutters |
| `.stack`, `--sm`, `--lg` | Vertical flex with gap |
| `.cluster`, `--between`, `--end`, `--center` | Wrapping row |
| `.grid`, `--2`, `--3`, `--4` | Auto-fitting columns |
| `.split`, `--aside-right`, `.split__sticky` | Sidebar layouts, one column on phones |
| `.eyebrow` | Small uppercase kicker with a wave mark |
| `.lede`, `.muted`, `.small`, `.strong`, `.nowrap`, `.pre-line` | Text (`.pre-line` keeps operator line breaks) |
| `.text-center` | Centred block |
| `.mt-0 .mt-sm .mt-md .mt-lg .mb-0 .mb-sm .mb-md` | Spacing |
| `.visually-hidden`, `.only-mobile`, `.only-desktop` | Visibility |
| `.skip-link`, `.site-main` | Used by `layout()` only |

```html
<p class="eyebrow">Sunamganj</p><h1>Boats on the haor</h1><p class="lede">…</p>
```

## Header and footer (rendered by `layout()`)

`.site-header .site-header__bar .brand .brand__mark .nav-toggle .site-nav .site-nav__list .site-nav__link
.site-footer .site-footer__horizon .site-footer__inner .site-footer__title`. Footer links: Boats, How it works,
List your boat, About, Privacy, Sign in/Dashboard. You do not write any of this.

## Page furniture

```js
pageHeader({ eyebrow: 'Operator', title: 'Your boats', lede: 'Add and edit listings.',
             actions: html`<a class="btn btn--primary" href="/operator/boats/new">Add a boat</a>` })
breadcrumbs([{ href: '/boats', label: 'Boats' }, { label: boat.name }])   // inside .container
```

Classes: `.page-header .page-header__actions .breadcrumbs`, and for in-page headings:

```html
<div class="section-header"><h2>Featured boats</h2><a class="btn btn--quiet" href="/boats">See all</a></div>
```

### Hero, steps, call-out, prose

```html
<section class="hero"><div class="container">
  <p class="eyebrow">Sunamganj, Bangladesh</p><h1>Find your boat on the <em>haor</em></h1><p class="lede">…</p>
  <div class="btn-row"><a class="btn btn--accent btn--lg" href="/boats">Browse boats</a>
    <a class="btn btn--secondary btn--lg" href="/list-your-boat">List your boat</a></div>
</div></section>

<ol class="steps"><li><h3 class="steps__title">Find a boat</h3><p>…</p></li></ol>

<div class="callout"><div><h2>Run a houseboat?</h2><p>…</p></div><a class="btn btn--accent" href="/register">Create a listing</a></div>

<div class="page"><article class="prose"><h1>Privacy</h1><h2>What we collect</h2><p>…</p></article></div>
```

`.page` is a centred reading column with gutters (no `.container` needed). `.prose` styles long text.

The hero already has its artwork; keep its content short.

## Buttons

```html
<button class="btn btn--primary">Save</button>
<a class="btn btn--secondary" href="…">Preview</a>
<button class="btn btn--quiet">Cancel</button>
<button class="btn btn--danger">Archive</button>
<a class="btn btn--accent">Browse boats</a>
<div class="btn-row btn-row--end">…</div>
```

| Class | Meaning |
| --- | --- |
| `.btn` + `--primary --secondary --quiet --danger --accent --whatsapp --call` | Variants |
| `--sm --lg --block` | Size; all stay at least 44px tall |
| `disabled`, `aria-disabled="true"`, `aria-busy="true"` | Disabled; busy shows a spinner |
| `.btn-row`, `--end`, `--stretch` | Button groups |

### Contact helpers

```js
contactActions(boat)                  // BoatDetail: full-width Call + WhatsApp + number, or a plain notice
contactBar(boat, { price })           // fixed bottom bar under 56.25em; once per page
callButton({ phone, slug, label, block })
whatsappButton({ whatsapp, boatName, slug, message, label, block })
whatsappUrl(digits, message)          // string
```

Pass `slug` to count the tap. `contactActions`/`contactBar` count only published listings, so previews are safe.
Classes: `.contact-actions .contact-actions__number .contact-bar .contact-bar__inner .contact-bar__price`.
The page gets bottom padding automatically when a contact bar is present.

## Forms

```js
html`<form class="form" method="post" novalidate>
  <p class="alert alert--danger" data-form-error role="alert" hidden></p>
  <div class="form-grid">
    ${field({ name: 'name', label: 'Boat name', required: true, help: 'The name painted on the boat.' })}
    ${field({ name: 'category', label: 'Category', type: 'select', options: [{ value: '', label: 'Choose' }] })}
    ${field({ name: 'amount', label: 'Price', type: 'number', prefix: '৳', attrs: { min: 1, inputmode: 'numeric' } })}
    ${field({ name: 'description', label: 'Description', type: 'textarea', rows: 5, wide: true, optional: true })}
    ${checkGroup({ legend: 'Facilities', name: 'facilities', options, selected })}
  </div>
  ${checkbox({ name: 'has_ac', label: 'This room has AC', checked: room.has_ac })}
  <div class="form-actions"><button class="btn btn--primary" type="submit">Save</button></div>
</form>`
```

- `field({ name, label, type, value, help, error, required, optional, id, options, rows, prefix, wide, attrs })`.
  `id` defaults to `f-<name>`; **pass a unique `id` when a name repeats on a page**.
- `checkbox({ name, label, value, checked, help, type, attrs })`; `type: 'radio'` for radios.
- `checkGroup({ legend, name, options, selected, help, type, wide })`; options are strings or `{ value, label, help }`.
- `attrs` refuses `style` and `on…`.

Markup when writing fields by hand (or building them in the browser):

```html
<div class="field is-invalid">
  <label class="field__label" for="f-x">Name <span class="field__optional">(optional)</span></label>
  <p class="field__help" id="f-x-help">…</p>
  <input class="input" id="f-x" name="x" aria-describedby="f-x-help f-x-error" aria-invalid="true">
  <p class="field__error" id="f-x-error">Enter a name.</p>
</div>
<fieldset class="field"><legend class="fieldset__legend">Meals</legend>
  <div class="check-group"><label class="check"><input type="radio" name="m" value="full"><span>All meals<span class="check__help">…</span></span></label></div></fieldset>
```

Controls: `.input .select .textarea`; `.input-affix .input-affix__prefix`; `.form-grid` with `.field--wide`;
`.form-section` (divided groups); `.form-actions--sticky` (save bar stays visible in long editors).

```html
<label class="upload"><span class="upload__title">Add photos</span>
  <span class="upload__help">JPG, PNG or WebP, up to 5 MB each</span>
  <input type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
```

## Filter panel

```html
<div class="split">
  <aside class="filters" aria-label="Filter boats">
    <button class="btn btn--secondary btn--block filters__toggle" type="button" aria-expanded="false"
            aria-controls="filters-body" data-toggle>Filters <span class="filters__count">2</span></button>
    <form class="filters__body" id="filters-body" method="get" action="/boats">
      <div class="filters__group">…field()…</div>
      <div class="filters__group"><div class="field-pair">…min…  …max…</div></div>
      <div class="filters__group">…checkGroup()…</div>
      <div class="filters__actions"><button class="btn btn--primary">Show boats</button><a class="btn btn--quiet" href="/boats">Clear</a></div>
    </form>
  </aside>
  <div>…results…</div>
</div>
```

Always open on wide screens, a toggle on phones, always open without JavaScript. Add `data-autosubmit` to a
`<select>` (such as sort) to submit on change; to submit a select outside the form, give it `form="filters-body"`.

## Cards and panels

`boatCard(card, { headingLevel })` renders an API BoatCard (photo or placeholder, badges, facts, "From" price):

```js
html`<div class="grid grid--3">${result.items.map(item => boatCard(item))}</div>`
```

```html
<article class="card card--link">
  <div class="card__media"><img src="…" alt="…"><div class="card__badges">…</div></div>
  <div class="card__body">
    <p class="card__eyebrow">Premium</p><h3 class="card__title"><a href="…">Name</a></h3>
    <p class="card__text">…</p><ul class="card__meta"><li>Up to 18 guests</li></ul>
    <div class="card__footer">…</div>
  </div>
</article>
```

`.card--link` makes the whole card clickable; use it only when the title link is the single action.

```html
<div class="panel"><div class="panel__header"><h2 class="panel__title">Rooms</h2><button class="btn btn--sm btn--secondary">Add</button></div>…</div>
```

`.panel--flat`, `.panel--tinted`.

## Badges and chips

```js
statusBadge('pending')   // draft | pending | published | rejected | suspended | archived
demoBadge()              // "Demonstration listing": use wherever is_demo is true
badge('Featured', 'featured')            // tones: info, featured, demo, or a status
chipList(boat.facilities)                // strings or { name }
removableChip('AC rooms', hrefWithoutIt) // active filter
```

```html
<span class="badge badge--published">Published</span>   <!-- badge--draft --pending --rejected --suspended --archived --demo --featured --info -->
<ul class="chip-list"><li class="chip">Rooftop deck</li><li><a class="chip chip--removable" href="…">AC</a></li></ul>
<div class="demo-notice"><div class="container"><p>Demonstration listing. It is not a real boat.</p></div></div>
```

`STATUS_LABELS` (exported by both modules) holds the wording: Draft, Waiting for review, Published, Not approved,
Suspended, Archived.

## Price

```js
priceTag(price, { from: true, size: 'lg' })   // "From ৳4,500 per person"; size: 'sm' | 'lg'
priceTag(null)                                // "Ask the operator for the price" (override: emptyText)
priceList(boat.prices)                        // one row per price
```

Classes: `.price --sm --lg --missing .price__from .price__amount .price__unit .price__label .price__note .price-list`.

## Formatting helpers

`formatBDT(4500)` → `৳4,500` (lakh grouping), `formatDate('2027-01-12')` → `12 Jan 2027`,
`formatPhone('+8801712345678')` → `+880 1712-345678`, `durationText(duration)` → `2 days, 1 night` / `Day trip`,
`safeUrl(url)` → the URL if http(s), else `''` (**use for `source_url`** and any operator-supplied link).
`THEMES` = `['blue', 'green', 'gold']`.

## Photos

```js
photoPlaceholder(boat.theme, { alt: '', note: true })  // original artwork, labelled "Illustration, not a photo"
gallery(boat.photos, { boatName: boat.name })          // cover first and large; tap opens a lightbox
```

```html
<ul class="gallery"><li class="gallery__item gallery__item--cover"><a href="big.jpg" data-lightbox data-caption="Rooftop"><img src="big.jpg" alt="Rooftop"></a></li></ul>

<ul class="gallery gallery--manage"><li class="gallery__item"><img src="…" alt="…">
  <p class="gallery__caption">Rooftop</p>
  <div class="gallery__actions"><button class="btn btn--sm btn--secondary">Make cover</button><button class="btn btn--sm btn--quiet">Delete</button></div></li></ul>
```

Artwork in `/img`: `boat-placeholder-{blue,green,gold}.svg`, `hero-haor.svg`, `horizon.svg`, `empty-boat.svg`,
`ripple.svg`, `wave.svg`, `favicon.svg`, `icon-{phone,chat,check,chevron}.svg`.
Classes: `.placeholder .placeholder__note`.

## Facts, lists, dates, disclosure

```html
<dl class="facts"><div><dt>Guests</dt><dd>Up to 18</dd></div></dl>
<dl class="dl"><dt>Boarding point</dt><dd>Anwarpur ghat</dd></dl>
<ul class="check-list check-list--columns"><li>Life jackets</li></ul>
<ul class="check-list check-list--excluded"><li>Transport to the ghat</li></ul>
<ul class="date-list"><li><span class="date-list__date">12 Jan 2027</span>From Anwarpur ghat</li></ul>
<details class="disclosure"><summary>Cancellation policy</summary><div class="disclosure__body">…</div></details>
```

## Tables

```js
dataTable({
  caption: 'Your boats',
  columns: [{ key: 'name', label: 'Boat' }, { key: 'views', label: 'Views', numeric: true },
            { key: 'actions', label: 'Actions', hideLabel: true }],
  rows: boats.map(b => ({ name: b.name, views: b.views, actions: html`<div class="btn-row">…</div>` })),
  empty: emptyState({ title: 'No boats yet' })
})
```

By hand: cards on phones need `data-label` on each cell and the `role` attributes (display changes drop table
semantics in some browsers).

```html
<div class="table-wrap"><table class="table table--stack" role="table">
  <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Boat</th><th role="columnheader" scope="col" class="is-num">Views</th></tr></thead>
  <tbody role="rowgroup"><tr role="row"><th role="rowheader" scope="row" data-label="Boat"><span>Neel Tara</span></th>
    <td role="cell" class="is-num" data-label="Views"><span>12</span></td></tr></tbody></table></div>
```

## Tabs

```js
linkTabs({ label: 'Listing status', items: [{ href: '?status=pending', label: 'Waiting', current: true, count: 3 }] })
tabs({ label: 'Boat editor', hash: true, items: [{ id: 'details', label: 'Details', content: html`…` }] })
```

```html
<div data-tabs data-tabs-hash>
  <div class="tabs" role="tablist" aria-label="Boat editor">
    <button class="tabs__tab" type="button" role="tab" id="tab-rooms" aria-controls="rooms" aria-selected="true">Rooms <span class="tabs__count">2</span></button>
  </div>
  <div role="tabpanel" id="rooms" aria-labelledby="tab-rooms" tabindex="0">…</div>
</div>
```

Arrow keys, Home and End work. Call `initTabs(container)` after inserting tabs with JavaScript.

## Stats, alerts, empty, loading, pagination

```js
html`<ul class="stats">${statTile({ label: 'Call taps', value: 41, hint: 'Last 30 days', href })}</ul>`
alertBox({ tone: 'warning', title: 'Not approved', message: reason, actions })   // .alert, --success, --warning, --danger
emptyState({ title: 'No boats match', message: 'Try fewer filters.', actions, headingLevel: 2, art: true })
loading('Loading your boats')
pagination({ page, pages, href: n => `/boats?${query}&page=${n}` })               // nothing when pages <= 1
```

```html
<ul class="stats"><li class="stat"><span class="stat__value">41</span><span class="stat__label"><a class="stat__link" href="…">Call taps</a></span><span class="stat__hint">Last 30 days</span></li></ul>
<div class="alert alert--success"><div class="alert__content"><strong class="alert__title">Saved</strong><p>…</p></div><button class="btn btn--sm btn--quiet" data-dismiss>Dismiss</button></div>
<div class="empty-state"><img class="empty-state__art" src="/img/empty-boat.svg" alt=""><h2 class="empty-state__title">…</h2><p>…</p><div class="btn-row">…</div></div>
<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>Loading…</span></div>
<span class="skeleton skeleton--media"></span><span class="skeleton skeleton--line"></span><span class="skeleton skeleton--line skeleton--short"></span>
<nav class="pagination" aria-label="Pages"><ul><li><a class="pagination__link" aria-current="page" href="?page=1">1</a></li><li class="pagination__gap">…</li></ul></nav>
```

`.error-page` and `.error-page__code` belong to `errorPage()`.

## Dialog and toast

In the browser use `confirmDialog` / `promptDialog`. For a server-rendered dialog:

```html
<button class="btn btn--secondary" type="button" data-dialog-open="add-room">Add a room</button>
<dialog class="dialog dialog--wide" id="add-room" aria-labelledby="add-room-title">
  <div class="dialog__header"><h2 class="dialog__title" id="add-room-title">Add a room</h2>
    <button class="dialog__close" type="button" aria-label="Close" data-dialog-close>×</button></div>
  <div class="dialog__body">…</div>
  <div class="dialog__actions"><button class="btn btn--secondary" type="button" data-dialog-close>Cancel</button><button class="btn btn--primary">Save</button></div>
</dialog>
```

`.dialog--lightbox` is used by the gallery. Toast markup (`.toast-region .toast .toast--success .toast--danger
.toast__message .toast__close`) is created by `toast()`.

## Browser helpers (`/js/ui.js`)

```js
import { $, $$, el, api, ApiError, toast, flash, confirmDialog, promptDialog, handleForm, setBusy,
         formValues, setFieldErrors, clearFieldErrors, initTabs, selectTab, openDialog, closeDialog,
         formatBDT, formatDate, priceText, statusBadge, STATUS_LABELS, loadingEl } from '/js/ui.js';
```

| Helper | Behaviour |
| --- | --- |
| `$(sel, root)`, `$$(sel, root)` | Query one / all (array) |
| `el(tag, props, ...children)` | Builds DOM safely; strings become text. `el('button', { class: 'btn', type: 'button', onClick }, 'Save')` |
| `api(path, { method, body, signal })` | JSON in and out, `null` for 204; a `File` body is sent raw. Throws `ApiError { message, status, fields, code }` |
| `handleForm(form, async (values, form, submitter) => {})` | Prevents reload, busy button, shows `ApiError` fields |
| `formValues(form)` | Checkbox **without** `value` → boolean; **with** `value` → array by name. Values are strings |
| `setFieldErrors(form, fields, message)`, `clearFieldErrors(form)` | Field keys match input `name`; the rest goes to `[data-form-error]` or a toast; opens the hidden tab |
| `setBusy(button, true)` | Disabled with spinner |
| `toast(message, { tone, duration })` | `info`, `success`, `danger` |
| `flash(message, { tone })` | Toast after the next page load |
| `confirmDialog({ title, message, confirmText, cancelText, danger })` | Promise → `true` / `false` |
| `promptDialog({ title, message, label, value, confirmText, danger, required, multiline, maxLength })` | Promise → string / `null` (reject and suspend reasons) |
| `initTabs(root)`, `selectTab(tab)` | Tabs; a `tabchange` event bubbles with `detail.id` |
| `openDialog(dialog)`, `closeDialog(dialog)` | Modal open with focus return |
| `formatBDT`, `formatDate`, `priceText(price)`, `statusBadge(status)`, `loadingEl(label)` | As on the server; the last two return elements |

Declarative attributes: `data-toggle` or `data-nav-toggle` (with `aria-controls`, toggles `.is-open`),
`data-dialog-open="id"`, `data-dialog-close`, `data-dismiss`, `data-lightbox`, `data-lightbox-group`,
`data-autosubmit`, `data-contact="call|whatsapp"` with `data-slug`.

```js
handleForm($('#boat-form'), async values => {
  await api(`/api/operator/boats/${id}`, { method: 'PATCH', body: values });
  toast('Saved', { tone: 'success' });
});
if (await confirmDialog({ title: 'Archive this boat?', confirmText: 'Archive', danger: true })) { … }
```

## Accessibility checklist

- WCAG AA contrast is built into the tokens; do not put `--sun-300` or `--water-300` text on light backgrounds.
- Keep visible focus. Targets are 44px or more; keep it so for any custom control.
- Every input has a `<label>`; icon-only buttons need `aria-label`.
- Motion stops under `prefers-reduced-motion`.
- Do not rely on colour alone: badges and errors always carry text.
