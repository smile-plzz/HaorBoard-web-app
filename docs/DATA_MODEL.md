# Data model

The authoritative definition is [`src/db/schema.js`](../src/db/schema.js).

```mermaid
erDiagram
  users ||--o| operators : "is"
  users ||--o{ sessions : has
  operators ||--o{ boats : runs
  categories ||--o{ boats : groups
  boats ||--o{ rooms : has
  boats ||--o{ trips : offers
  boats ||--o{ prices : publishes
  rooms ||--o{ prices : "priced by"
  trips ||--o{ prices : "priced by"
  boats ||--o{ departure_schedules : advertises
  boats ||--o{ media : shows
  boats }o--o{ facilities : boat_facilities
  trips }o--o{ destinations : trip_destinations
  boats ||--o{ listing_views : counts
  boats ||--o{ contact_events : counts
  users ||--o{ admin_actions : performs
```

## Notes

- `media` holds boat and room photographs in one table; a `room_id` marks a room photograph.
- `prices.basis` states the unit. `valid_date` makes a price apply to one departure date.
- `rooms.quantity` is the number of identical cabins of that type.
- `boats.is_demo` and `operators.is_demo` mark demonstration content.
- Account status (`users.status`), verification (`operators.verification_status`) and publication
  (`boats.listing_status`) are separate. Verification is unused until release 2.
- Deleting a boat removes its cabins, trips, prices, dates, photographs and counts. Listings are normally
  archived instead.

## Migration from the booking prototype

On first start against a prototype database the service:

1. writes a snapshot named `backup-before-discovery-<time>.sqlite` in `DATA_DIR`;
2. renames the old tables to `legacy_*`;
3. creates the new tables and copies boats, rooms, departure dates and per-person rates;
4. leaves holds, bookings and offers untouched in `legacy_*`.

Sample boats are published in development and left as drafts in production. Other earlier boats become drafts
under "Unclaimed earlier listings", because the prototype recorded no owner or contact number for them.

The `legacy_*` tables contain guest names and phone numbers from demo use. Drop them only after the owner of the
deployment approves it.
