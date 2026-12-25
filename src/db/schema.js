export const SCHEMA_VERSION = 1;

export const SCHEMA = `
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('traveller','operator','admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE operators (
  id INTEGER PRIMARY KEY,
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  business_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  operating_location TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK(verification_status IN ('unverified','pending','verified','rejected')),
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE facilities (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general', icon TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE destinations (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE boats (
  id INTEGER PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  category_id INTEGER REFERENCES categories(id),
  location TEXT NOT NULL DEFAULT '',
  total_capacity INTEGER CHECK(total_capacity IS NULL OR total_capacity > 0),
  decks INTEGER CHECK(decks IS NULL OR decks > 0),
  bathroom_info TEXT NOT NULL DEFAULT '',
  dining_info TEXT NOT NULL DEFAULT '',
  highlights TEXT NOT NULL DEFAULT '',
  child_policy TEXT NOT NULL DEFAULT '',
  extra_guest_policy TEXT NOT NULL DEFAULT '',
  cancellation_policy TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  theme TEXT NOT NULL DEFAULT 'blue',
  is_demo INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  listing_status TEXT NOT NULL DEFAULT 'draft'
    CHECK(listing_status IN ('draft','pending','published','rejected','suspended','archived')),
  status_reason TEXT NOT NULL DEFAULT '',
  submitted_at INTEGER,
  approved_at INTEGER,
  edited_after_review INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX boats_operator ON boats(operator_id);
CREATE INDEX boats_status ON boats(listing_status);

CREATE TABLE boat_facilities (
  boat_id INTEGER NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
  facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  PRIMARY KEY(boat_id, facility_id)
);

CREATE TABLE rooms (
  id INTEGER PRIMARY KEY,
  boat_id INTEGER NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK(capacity > 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity > 0),
  bed_type TEXT NOT NULL DEFAULT '',
  has_ac INTEGER NOT NULL DEFAULT 0,
  attached_bathroom INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  features TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX rooms_boat ON rooms(boat_id);

CREATE TABLE trips (
  id INTEGER PRIMARY KEY,
  boat_id INTEGER NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  duration_type TEXT NOT NULL CHECK(duration_type IN ('day','overnight','multi')),
  days INTEGER NOT NULL CHECK(days > 0),
  nights INTEGER NOT NULL CHECK(nights >= 0),
  boarding_point TEXT NOT NULL DEFAULT '',
  itinerary TEXT NOT NULL DEFAULT '',
  meal_plan TEXT NOT NULL DEFAULT 'unspecified'
    CHECK(meal_plan IN ('unspecified','none','partial','full')),
  meals_note TEXT NOT NULL DEFAULT '',
  activities TEXT NOT NULL DEFAULT '',
  inclusions TEXT NOT NULL DEFAULT '',
  exclusions TEXT NOT NULL DEFAULT '',
  extra_charges TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX trips_boat ON trips(boat_id);

CREATE TABLE trip_destinations (
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  destination_id INTEGER NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(trip_id, destination_id)
);

CREATE TABLE prices (
  id INTEGER PRIMARY KEY,
  boat_id INTEGER NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
  room_id INTEGER REFERENCES rooms(id) ON DELETE CASCADE,
  trip_id INTEGER REFERENCES trips(id) ON DELETE CASCADE,
  basis TEXT NOT NULL CHECK(basis IN ('person','room','boat','night','package','custom')),
  amount INTEGER NOT NULL CHECK(amount > 0),
  currency TEXT NOT NULL DEFAULT 'BDT',
  label TEXT NOT NULL DEFAULT '',
  guests_included INTEGER CHECK(guests_included IS NULL OR guests_included > 0),
  valid_date TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX prices_boat ON prices(boat_id);
CREATE INDEX prices_basis ON prices(basis, amount);

CREATE TABLE departure_schedules (
  id INTEGER PRIMARY KEY,
  boat_id INTEGER NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
  trip_id INTEGER REFERENCES trips(id) ON DELETE CASCADE,
  departure_date TEXT NOT NULL,
  return_date TEXT NOT NULL,
  departure_info TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX schedules_boat ON departure_schedules(boat_id, departure_date);

-- Boat and room photographs. room_id NULL means a boat gallery photograph.
CREATE TABLE media (
  id INTEGER PRIMARY KEY,
  boat_id INTEGER NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
  room_id INTEGER REFERENCES rooms(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_cover INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX media_boat ON media(boat_id, room_id, sort_order);

CREATE TABLE listing_views (
  boat_id INTEGER NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(boat_id, day, visitor_hash)
);
CREATE TABLE contact_events (
  id INTEGER PRIMARY KEY,
  boat_id INTEGER NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('call','whatsapp')),
  visitor_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX contact_events_boat ON contact_events(boat_id, created_at);

CREATE TABLE admin_actions (
  id INTEGER PRIMARY KEY,
  admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
`;
