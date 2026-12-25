# API and module contract

This is the agreed interface between the backend, public pages, portal and content code. Change it here first.

## Product boundary

HaorBoard helps travellers find a houseboat and contact its operator by phone or WhatsApp. It has **no** booking,
reservation, hold, availability, checkout, payment, offer or refund feature. Departure dates are **advertised
schedules**, never availability. Nothing is labelled "verified" in release 1.

## Conventions

- Node 22.13+ (production 24). ES modules. No npm packages.
- JSON in and out. Errors: `{ "error": string, "fields"?: { field: message }, "code"?: string }`.
- Throw `new HttpError(status, message, { fields, code })` from `src/http/errors.js`.
- Money is a whole number of BDT. Dates are `YYYY-MM-DD` in Asia/Dhaka (`today()` in `src/util.js`).
- Phones are stored as `+8801XXXXXXXXX` (`normalizePhone`).
- HTML is built with `` html`` `` from `src/views/html.js`, which escapes by default.
- Content Security Policy: **no inline scripts, no inline event handlers, no `style=""` attributes, no `<style>`
  blocks**. Scripts and styles live in `public/js` and `public/css` and are served from the site root
  (`/js/...`, `/css/...`, `/img/...`). Setting `element.style.x` from JavaScript is allowed.

## Request context

Handlers are registered in `register(router)` and receive `ctx` (see `src/http/app.js`):
`ctx.db`, `ctx.config`, `ctx.storage`, `ctx.limiter`, `ctx.params`, `ctx.query`, `ctx.user` (or null), `ctx.ip`,
`ctx.baseUrl`, `ctx.visitorHash()`, `ctx.requireRole(...roles)`, `await ctx.json()`, `await ctx.raw(limit)`,
`ctx.send(status, data, headers)`, `ctx.html(status, markup, headers)`, `ctx.text(status, content, type, headers)`,
`ctx.redirect(location, status, headers)`. `ctx.app` is `{ db, config, storage, limiter }`.

## Access rules

- Operator routes call `ctx.requireRole('operator')` and then load every record **through the signed-in
  operator's id**. A record that is missing or belongs to someone else is `404`, never `403`.
- Admin routes call `ctx.requireRole('admin')`. Every admin change writes an `admin_actions` row.
- A suspended user has no sessions, cannot sign in, and none of their listings are public.
- The session is checked again after a request body has arrived. A temporary password opens nothing but the
  password change.
- A listing is public only when `listing_status='published'` and its operator's user is absent (demo) or active.

## Listing states

`draft`, `pending`, `published`, `rejected`, `suspended`, `archived`.

| Actor | Action | From | To |
| --- | --- | --- | --- |
| operator | submit | draft, rejected | `pending`; or `published` directly if `approved_at` is set and it was only unpublished |
| operator | unpublish | published, pending | `draft` |
| operator | archive | any except suspended | `archived` |
| operator | restore | archived | `draft` |
| admin | approve | pending | `published` (sets `approved_at`, clears `edited_after_review`) |
| admin | reject (reason required) | pending | `rejected` (clears `approved_at`) |
| admin | suspend (reason required) | any except suspended | `suspended` |
| admin | reinstate | suspended | `draft` (clears `approved_at`, so it is reviewed again) |

Submitting requires: name, description, location, at least one contact number on the operator profile.
Changing a listing that has `approved_at` (its details, rooms, trips, prices, schedules or photos) sets
`edited_after_review=1`. Admins see those listings and can `mark_reviewed`. So does changing a public profile
field (business name, description, contact numbers, operating location). A `pending` or `published` listing cannot
have its description or location emptied, and its operator must keep at least one contact number.
One operator's photographs are limited to 100 MB in total.

## Prices

`{ id, amount, basis, label, guests_included, valid_date, room_id, trip_id, unit }`

- `basis`: `person`, `room`, `boat`, `night`, `package`, `custom`.
- `unit` is the text to show: "per person", "per room", "whole boat, per trip", "per room per night" or
  "whole boat per night" (`night` with or without a room), "per trip package", or the label for `custom`.
- `room` needs `room_id`. `boat` must not have `room_id`. `custom` needs `label`.
- A price with `valid_date` applies to that departure date only and replaces the undated price with the same
  room, trip, basis and label.
- **Never compare or convert between bases.** Search price filters and price sorting use one basis
  (default `person`). Always print the unit next to an amount.

## Public API

| Method and path | Result |
| --- | --- |
| GET `/api/health` | `{ ok: true }` |
| GET `/api/meta` | `{ categories, facilities, destinations, bases, meal_plans, duration_types }` |
| GET `/api/boats` | search result (below) |
| GET `/api/boats/:slug` | BoatDetail, or 404 unless public |
| POST `/api/boats/:slug/contact` `{ type: 'call' \| 'whatsapp' }` | 204; rate limited |

Search parameters: `q`, `basis`, `price_min`, `price_max`, `guests`, `room_capacity`, `category` (slug),
`ac` (`yes`/`no`), `facility` (slug, repeatable, all required), `duration` (`day`/`overnight`/`multi`),
`destination` (slug), `meals` (`full`/`partial`/`any`), `date`, `sort`
(`recommended` default, `price_asc`, `price_desc`, `capacity`, `newest`), `page` (12 per page).
Unknown or invalid values are ignored, never an error. All filters combine with AND. `duration`, `destination`,
`meals` and `date` must be satisfied by the **same** trip (a schedule without a trip matches any trip).
Listings with no price in the chosen basis are excluded when `price_min`/`price_max` is set and sort last under
price sorting. `guests` compares `total_capacity`, or the sum of `capacity * quantity` when unset.

Search result: `{ items: [BoatCard], total, page, pages, basis, excluded_by_basis }` where `excluded_by_basis`
counts listings that match everything else but publish no price in that basis while a price limit is set.

BoatCard: `{ id, slug, name, tagline, location, category: {slug,name}|null, total_capacity, room_count,
max_room_capacity, has_ac, is_demo, featured, theme, cover: url|null, operator_name,
price: Price|null, other_price: Price|null, duration: {days,nights,type}|null, next_date: date|null }`
(`price` is the lowest in the chosen basis; `other_price` is set only when `price` is null).

BoatDetail: `{ id, slug, name, tagline, description, location, category, total_capacity, room_count, decks,
bathroom_info, dining_info, highlights: [string], child_policy, extra_guest_policy, cancellation_policy,
source_url, theme, is_demo, featured, listing_status, updated_at,
operator: { business_name, description, operating_location },
contact: { phone: '+880...'|null, whatsapp: '880...'|null },
facilities: [{slug,name,category}], photos: [{id,url,caption,is_cover}],
rooms: [{id,name,capacity,quantity,bed_type,has_ac,attached_bathroom,description,features:[string],photos,prices}],
trips: [{id,name,duration_type,days,nights,boarding_point,itinerary,meal_plan,meals_note,activities,inclusions,
exclusions,extra_charges,destinations:[{slug,name}],prices}],
prices: [Price]  (boat-level: no room and no trip),
schedules: [{id,departure_date,return_date,departure_info,notes,trip_id}]  (today or later, not hidden) }`

`rooms` and `trips` contain published ones only. A price tied to both a room and a trip appears under the room.
`whatsapp` is digits only, ready for `https://wa.me/<digits>?text=...`. Demo listings have no contact numbers.

## Accounts API

| Method and path | Body | Result |
| --- | --- | --- |
| POST `/api/auth/register` | `name, business_name?, phone, whatsapp?, email?, address, operating_location, password` | 201 `{ user, operator }`, signs in |
| POST `/api/auth/login` | `phone, password` | `{ user, operator }` |
| POST `/api/auth/logout` | | 204 |
| GET `/api/auth/me` | | `{ user, operator }`, both null when signed out |
| POST `/api/auth/password` | `current_password, new_password` | 204; signs out other sessions |

Passwords are 8 to 200 characters. Login and registration are rate limited (login by phone and by address).
`user`: `{ id, name, phone, email, role, must_change_password }`. Self-registration always creates an operator.

## Operator API (role `operator`)

| Method and path | Notes |
| --- | --- |
| GET `/api/operator/overview` | `{ boats, published, pending, drafts, rooms, views_30d, call_clicks_30d, whatsapp_clicks_30d, recent: [{id,name,listing_status,status_reason,updated_at}] }` |
| GET, PATCH `/api/operator/profile` | `name, business_name, description, contact_phone, whatsapp, email, address, operating_location` |
| GET, POST `/api/operator/boats` | list / create (returns `{ id, slug }`) |
| GET, PATCH `/api/operator/boats/:id` | full record: boat fields, `category` slug, `facilities` [slugs], `rooms`, `trips` (with `destinations` slugs), `prices`, `schedules`, `photos` (all, with `room_id`) |
| POST `/api/operator/boats/:id/status` | `{ action: 'submit'\|'unpublish'\|'archive'\|'restore' }` |
| POST `/api/operator/boats/:id/rooms`; PATCH, DELETE `/api/operator/rooms/:id` | `name, capacity, quantity, bed_type, has_ac, attached_bathroom, description, features, published` |
| POST `/api/operator/boats/:id/trips`; PATCH, DELETE `/api/operator/trips/:id` | `name, duration_type, days, nights, boarding_point, itinerary, meal_plan, meals_note, activities, inclusions, exclusions, extra_charges, destinations, published` |
| POST `/api/operator/boats/:id/prices`; PATCH, DELETE `/api/operator/prices/:id` | `amount, basis, label, guests_included, room_id, trip_id, valid_date` |
| POST `/api/operator/boats/:id/schedules`; PATCH, DELETE `/api/operator/schedules/:id` | `departure_date, return_date, departure_info, notes, trip_id, hidden` |
| POST `/api/operator/boats/:id/media?room_id=&caption=` | **raw image body**, `Content-Type: image/jpeg\|png\|webp`, max 5 MB, max 30 boat and 10 per-room photos; returns `{ id, url }` |
| PATCH `/api/operator/media/:id` `{ caption?, is_cover? }`; DELETE | |
| PUT `/api/operator/boats/:id/media/order` | `{ ids: [...], room_id: null\|number }` |

Create and PATCH accept the same field names; PATCH changes only the fields sent. `features` and `highlights`
are newline-separated text. `category` is a slug or empty. PATCH/POST return the saved `{ id }`.
Boat fields: `name, tagline, description, location, category, total_capacity, decks, bathroom_info, dining_info,
highlights, child_policy, extra_guest_policy, cancellation_policy, source_url, theme, facilities`.

## Admin API (role `admin`)

| Method and path | Notes |
| --- | --- |
| GET `/api/admin/overview` | `{ pending, published, suspended, edited, operators, users, new_operators_7d }` |
| GET `/api/admin/listings?status=&edited=1&q=&page=` | `{ items: [{id,slug,name,listing_status,status_reason,edited_after_review,featured,is_demo,operator_id,operator_name,user_id,updated_at,submitted_at}], total, page, pages }` |
| GET `/api/admin/listings/:id` | full operator-style record plus `operator` |
| POST `/api/admin/listings/:id/decision` | `{ action: 'approve'\|'reject'\|'suspend'\|'reinstate'\|'mark_reviewed'\|'feature'\|'unfeature', reason?, seen_updated_at? }`. `seen_updated_at` is the `updated_at` of the record the administrator read; `approve` and `mark_reviewed` answer 409 `listing_changed` when the listing has changed since |
| GET `/api/admin/users?q=&page=` | operator directory: `{ items: [{id,name,phone,email,role,status,created_at,business_name,operating_location,address,boats}], total, page, pages }` |
| POST `/api/admin/users/:id/status` | `{ status: 'active'\|'suspended', reason? }`; not on yourself or another admin |
| POST `/api/admin/users/:id/reset-password` | `{ temporary_password }` shown once; forces a change at next sign-in |
| GET `/api/admin/audit?page=` | `{ items: [{id,action,entity_type,entity_id,detail,created_at,admin_name}], total, page, pages }` |

## Server-side modules (provided by the backend, used by page code)

`src/domain/catalog.js`
- `parseFilters(URLSearchParams)` → filters object (normalized; safe to re-serialize)
- `searchBoats(app, filters)` → search result
- `getMeta(db)` → the `/api/meta` object
- `getPublicBoat(app, slug)` → BoatDetail or null
- `getPreviewBoat(app, id)` → BoatDetail for any status, or null (**the caller checks ownership**)
- `featuredBoats(app, limit)` → BoatCard[] (featured first, then newest)
- `publicListingSlugs(db)` → `[{ slug, updated_at, is_demo }]` for the sitemap

`src/domain/analytics.js`
- `recordView(db, boatId, visitorHash)` — one per visitor per day

`src/domain/boats.js`
- `ownerOfBoat(db, boatId)` → the owning `user_id` or null

## Page modules

`src/views/layout.js` (design system):
`layout({ title, description, canonical, ogImage, jsonLd, noindex, body, styles = [], scripts = [], user, active })`
returns a complete document. `tokens.css`, `base.css`, `components.css` are always linked; `styles` adds more
hrefs. `scripts` are module `src` values; `/js/ui.js` is always loaded. `jsonLd` is a plain object or array.
`active` is one of `home`, `boats`, `how`, `owners`.

`src/views/seo.js` (content): `homeMeta(baseUrl)`, `catalogMeta(baseUrl, filters)`, `boatMeta(boat, baseUrl)`
each return `{ title, description, canonical, ogImage?, jsonLd?, noindex? }` to spread into `layout`.

`src/db/seed.js` (content): `seedDemo(db)` — idempotent demonstration listings, `is_demo=1`, no contact
numbers, status `published`.

## Routes

| Path | Owner |
| --- | --- |
| `/`, `/boats`, `/boats/:slug`, `/operator/preview/:id` | public pages |
| `/register`, `/login`, `/operator`, `/admin` | portal |
| `/how-it-works`, `/about`, `/privacy`, `/list-your-boat`, `/sitemap.xml`, `/robots.txt`, legacy redirects | content |

Legacy redirects: `/owner` → `/operator`; `/?showcase=nautilus` → `/boats/nautilus` (handled by the home route).
