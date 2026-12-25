# Implementation plan and task tracker

Goal: turn the booking prototype into a houseboat discovery and operator-contact platform.
Branch: `feat/discovery-platform`. The live site deploys from `main` and is unchanged until merge.

## Assessment of the starting point (`main` at 0e23ed2)

- One server file, one frontend script, one integration test. Small enough to refactor in place.
- Reusable: boats, rooms, departure dates, dated per-person rates, publish toggles, itinerary and inclusions.
- Removed: holds, checkout, bookings, offers, room blocks, 5% fee, shared owner password, their tests and docs.
- The live service showed only the four seed boats, with seed dates generated on the day of inspection
  (25 December 2026), which indicates its database is not persisted across restarts.
- The old test passed on Linux CI; on Windows it failed only while deleting temporary files.

## Decisions

- Node built-ins, SQLite, server-rendered public pages, vanilla JavaScript. No framework or npm packages.
- Self-registration, with admin approval before a listing is public.
- Photos on local disk, or any S3-compatible bucket when `S3_*` is set.
- Release 1 is discovery, contact, operator portal, moderation and contact counts.
  Release 2 is verification documents, favourites and richer analytics.
- No SMS or email service: an admin issues temporary passwords.

## Tasks

| ID | Task | Worker | Depends on | Status |
| --- | --- | --- | --- | --- |
| T1 | Schema, legacy migration, HTTP core, sessions, storage, API contract | Lead | | Done |
| T2 | Accounts, catalogue search, operator, media and admin APIs | Agent 1 backend | T1 | Done |
| T3 | Design system and page shell | Agent 2 design | T1 | Done |
| T4 | SEO, information pages, demonstration data | Agent 6 content | T1 | Done |
| T5 | Home, search and boat pages | Agent 3 traveller | T2, T3 | Done |
| T6 | Registration, operator portal and admin screens | Agent 4 operator | T2, T3 | Done |
| T7 | Security and quality review | Agent 5 QA | T4, T5, T6 | Done |
| T8 | Integration, browser check, documentation, report | Lead | T7 | Done |

## Dependency order

T1, then T2 + T3 + T4 together, then T5 + T6 together, then T7, then T8.

## Evidence

| ID | Main files | Checked by |
| --- | --- | --- |
| T1 | `src/db`, `src/http`, `src/auth`, `src/storage`, `docs/API.md` | `test/foundation.test.js` |
| T2 | `src/routes/api-*`, `src/domain` | `test/api-*.test.js` |
| T3 | `src/views/layout.js`, `components.js`, `public/css`, `public/js/ui.js` | headless Edge, 360 and 1280 px |
| T4 | `src/views/seo.js`, `pages/info.js`, `src/db/seed.js` | `test/content.test.js` |
| T5 | `src/routes/pages-public.js`, `src/views/pages` | `test/pages-public.test.js`, headless Edge, 390 and 1280 px |
| T6 | `public/js/portal`, `public/js/admin`, the two guides | `test/pages-portal.test.js`, headless Edge |
| T7 | fixes across the above | `test/security.test.js`, `test/hardening.test.js` |
| T8 | documentation | 80 tests on Node 22.23 and 24.19.0; admin approval, contact taps and operator counts in headless Edge |

## Open before launch

- Confirm the Render service has a paid instance with a disk, and set `ADMIN_PHONE`.
- Preview deployment not done: the branch is on GitHub; a Render service is still needed (`docs/DEPLOYMENT.md`).
  Nothing has run on Render, on a real phone, in Safari or Firefox, or with a screen reader. The browser check also
  passed locally with `NODE_ENV=production`.
- After first deploy, check that rate limits apply per visitor (`docs/DEPLOYMENT.md`).
- Object storage has been tested against the AWS signature example, not against a real bucket.
- Publish a contact address on the privacy page.
- Old guest names and phone numbers remain in `legacy_*` tables until their removal is approved.
- Photos stay reachable by their address after a listing is suspended.
- Migrated non-demo prototype listings have no owner and cannot be published (the live catalogue had none).

