# Architecture and booking rules

## Why this implementation

The prototype is one Node.js service with static HTML/CSS/JavaScript and SQLite. Node's built-in HTTP, crypto and SQLite modules avoid runtime packages. SQLite's `BEGIN IMMEDIATE` transaction keeps the inventory claim small enough to inspect. This is suitable for a **single-instance demo**, not a final multi-operator payments system.

| File | Responsibility |
| --- | --- |
| `public/index.html`, `styles.css`, `app.js` | Discovery, room selection, simulated checkout, offers and owner interface |
| `server.js` | API, session, SQLite schema, sample seed data and inventory transactions |
| `test/booking.test.js` | Booking conflict and offer integration test |
| `render.yaml` | One web service, secrets, health check and persistent disk |

Neel Tara, Jolpoth and Shonar Nouka are **invented sample boats**. Nautilus is a sourced **concept preview** with illustrative, unverified room instances and dates; see [Nautilus showcase](NAUTILUS_SHOWCASE.md).

## Inventory and price

- A `boat` has rooms and dated departures. A `room` has capacity and per-person price. Listed total = capacity × rate.
- A confirmed booking or active checkout hold claims one room for one departure. An owner can block an external sale; the prototype records that as a zero-value booking.
- An offer stores proposed/final **total** and guest count. It does not create a hold or reduce room privacy.
- Current schema does not support date-specific room rates, cabin-specific policies, whole-boat charter, multiple rooms in one checkout, or a real route/meal catalog. Model those before onboarding owners.

## Booking state

```mermaid
stateDiagram-v2
  [*] --> Available
  Available --> Held: Checkout starts
  Held --> Confirmed: Demo checkout
  Held --> Available: Hold expires
  Confirmed --> [*]
```

A hold expires after ten minutes. Expired holds are cleared lazily on inventory API calls. A partial unique index prevents two active holds for a room/departure; a booking uniqueness constraint prevents two bookings. `BEGIN IMMEDIATE` guards the availability check and claim together. The test runs two concurrent holds and expects one success and one conflict.

**Production change:** `/api/checkout` currently books immediately after a demo button click. Real confirmation must follow a verified payment event, with idempotency, checkout expiry, failure recovery and reconciliation.

## Offer state

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Accepted: Owner accepts
  Pending --> Countered: Owner counters
  Pending --> Declined: Owner declines
  Countered --> Accepted: Traveler accepts
  Accepted --> Booked: Checkout
  Pending --> Expired
  Countered --> Expired
  Accepted --> Expired
```

Offers begin with a 48-hour expiry; accepted or countered prices last 24 hours. The room can sell while an offer is open. Checkout holds it only if still available. Retrieval by random ID and phone-string matching on counter acceptance are **demo conveniences, not adequate customer identity verification**.

## API

Write endpoints accept JSON; amounts are integer BDT. Owner endpoints require a shared demo owner cookie.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health`, `/api/catalog` | Health; boats and room availability |
| POST | `/api/holds`, `/api/checkout` | Timed hold; **simulated** booking |
| GET | `/api/bookings/:id` | Sample booking without guest contact fields |
| POST / GET | `/api/offers`, `/api/offers/:id` | Propose and inspect offer |
| POST | `/api/offers/:id/accept` | Accept counteroffer |
| POST / GET | `/api/login`, `/api/logout`, `/api/session` | Demo owner session |
| GET | `/api/owner/overview` | Offers and bookings |
| POST | `/api/owner/departures`, `/api/owner/rooms/block`, `/api/owner/offers/:id` | Manage dates, external sales and offers |

## Known limitations

- Shared owner password reaches all boats; no individual authorization, rate limiting, audit trail or notifications.
- No payment records or payouts. Displayed 5% fee is an **illustrative deduction from the total**, not an extra customer charge.
- Public booking lookup uses an unguessable ID, not a customer account. Off-platform sales require manual blocking.
- CSS artwork replaces verified photos. Safety equipment, policies, route permissions and operator identity are not verified.
- SQLite on one Render disk cannot scale horizontally. A shared datastore and migration will be needed later.

Production design needs owner/customer accounts, per-departure rates, provider-supported payments and payouts, refunds, immutable policy snapshots, trip-change notices, support, data protection and backups.
