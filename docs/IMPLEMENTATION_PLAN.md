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
| T2 | Accounts, catalogue search, operator, media and admin APIs | Agent 1 backend | T1 | Not started |
| T3 | Design system and page shell | Agent 2 design | T1 | Not started |
| T4 | SEO, information pages, demonstration data | Agent 6 content | T1 | Not started |
| T5 | Home, search and boat pages | Agent 3 traveller | T2, T3 | Not started |
| T6 | Registration, operator portal and admin screens | Agent 4 operator | T2, T3 | Not started |
| T7 | Security and quality review | Agent 5 QA | T4, T5, T6 | Not started |
| T8 | Integration, browser check, documentation, report | Lead | T7 | Not started |

## Dependency order

T1, then T2 + T3 + T4 together, then T5 + T6 together, then T7, then T8.
