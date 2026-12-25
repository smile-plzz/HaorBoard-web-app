// Operator-side records. Every lookup goes through the operator id, so another operator's
// record looks exactly like a missing one.
import { HttpError } from '../http/errors.js';
import { transaction } from '../db/index.js';
import { slugify, today } from '../util.js';
import { BASES, toPrice } from './pricing.js';
import { DURATION_TYPES, MEAL_PLANS, listPhotos } from './catalog.js';
import { operatorActivity } from './analytics.js';
import { deleteStored } from './media.js';
import {
  choice, date, flag, integer, invalid, lines, reference, slug, slugList, text, validate, webUrl
} from './validation.js';

const MAX = { boats: 50, rooms: 50, trips: 30, prices: 300, schedules: 500 };
const DAY_MS = 86400000;
const addDays = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const paragraph = max => text(max, { multiline: true });
const notFound = () => new HttpError(404, 'Not found');

const BOAT_RULES = {
  name: text(100, { required: true, min: 2 }),
  tagline: text(160),
  description: paragraph(5000),
  location: text(160),
  category: text(60),
  total_capacity: integer(1, 1000),
  decks: integer(1, 10),
  bathroom_info: paragraph(1000),
  dining_info: paragraph(1000),
  highlights: lines(20, 120),
  child_policy: paragraph(1000),
  extra_guest_policy: paragraph(1000),
  cancellation_policy: paragraph(1000),
  source_url: webUrl(500),
  theme: slug(30, 'blue'),
  facilities: slugList(40)
};

const ROOM_RULES = {
  name: text(80, { required: true }),
  capacity: integer(1, 100, { required: true }),
  quantity: integer(1, 100, { fallback: 1 }),
  bed_type: text(80),
  has_ac: flag(0),
  attached_bathroom: flag(0),
  description: paragraph(2000),
  features: lines(20, 120),
  published: flag(1)
};

const TRIP_RULES = {
  name: text(100, { required: true }),
  duration_type: choice(DURATION_TYPES, { required: true }),
  days: integer(1, 30),
  nights: integer(0, 30),
  boarding_point: text(160),
  itinerary: paragraph(5000),
  meal_plan: choice(MEAL_PLANS, { fallback: 'unspecified' }),
  meals_note: paragraph(500),
  activities: paragraph(2000),
  inclusions: paragraph(2000),
  exclusions: paragraph(2000),
  extra_charges: paragraph(1000),
  destinations: slugList(20),
  published: flag(1)
};

const PRICE_RULES = {
  amount: integer(1, 10_000_000, { required: true }),
  basis: choice(BASES, { required: true }),
  label: text(60),
  guests_included: integer(1, 1000),
  room_id: reference(),
  trip_id: reference(),
  valid_date: date()
};

const SCHEDULE_RULES = {
  departure_date: date({ required: true }),
  return_date: date(),
  departure_info: text(300),
  notes: paragraph(1000),
  trip_id: reference(),
  hidden: flag(0)
};

// Table and column names below come only from this code, never from a request.
function insert(db, table, values) {
  const columns = Object.keys(values);
  const result = db.prepare(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`)
    .run(...Object.values(values));
  return Number(result.lastInsertRowid);
}

function update(db, table, id, values) {
  const columns = Object.keys(values);
  if (!columns.length) return;
  db.prepare(`UPDATE ${table} SET ${columns.map(c => `${c}=?`).join(',')} WHERE id=?`).run(...Object.values(values), id);
}

function checkLimit(db, table, column, value, max, noun) {
  const { n } = db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${column}=?`).get(value);
  if (n >= max) throw new HttpError(409, `You can add at most ${max} ${noun}`);
}

/** Records a change to a listing. Changes after approval are flagged for the administrators. */
export function markEdited(db, boatId) {
  db.prepare(`UPDATE boats SET updated_at=?,
    edited_after_review=CASE WHEN approved_at IS NULL THEN edited_after_review ELSE 1 END WHERE id=?`)
    .run(Date.now(), boatId);
}

export function ownerOfBoat(db, boatId) {
  return db.prepare('SELECT o.user_id FROM boats b JOIN operators o ON o.id=b.operator_id WHERE b.id=?')
    .get(boatId)?.user_id ?? null;
}

export function operatorFor(db, userId) {
  const operator = db.prepare('SELECT * FROM operators WHERE user_id=?').get(userId);
  if (!operator) throw new HttpError(404, 'Operator profile not found');
  return operator;
}

export function ownedBoat(db, operatorId, boatId) {
  const boat = db.prepare('SELECT * FROM boats WHERE id=? AND operator_id=?').get(boatId, operatorId);
  if (!boat) throw notFound();
  return boat;
}

/** A room, trip, price, schedule or photograph that belongs to one of the operator's boats. */
export function ownedChild(db, table, operatorId, id) {
  if (!['rooms', 'trips', 'prices', 'departure_schedules', 'media'].includes(table)) throw new Error('Unknown table');
  const row = db.prepare(`SELECT c.* FROM ${table} c JOIN boats b ON b.id=c.boat_id
    WHERE c.id=? AND b.operator_id=?`).get(id, operatorId);
  if (!row) throw notFound();
  return row;
}

export function listOperatorBoats(app, operatorId) {
  const rows = app.db.prepare(`SELECT b.id,b.slug,b.name,b.tagline,b.location,b.listing_status,b.status_reason,
    b.edited_after_review,b.featured,b.is_demo,b.submitted_at,b.updated_at,
    (SELECT count(*) FROM rooms r WHERE r.boat_id=b.id) AS room_count,
    (SELECT count(*) FROM media m WHERE m.boat_id=b.id) AS photo_count
    FROM boats b WHERE b.operator_id=? ORDER BY b.updated_at DESC, b.id DESC`).all(operatorId);
  return rows.map(row => {
    const photos = listPhotos(app, row.id);
    const cover = photos.find(p => p.room_id === null && p.is_cover) || photos.find(p => p.is_cover);
    return {
      ...row,
      edited_after_review: Boolean(row.edited_after_review),
      featured: Boolean(row.featured),
      is_demo: Boolean(row.is_demo),
      cover: cover?.url ?? null
    };
  });
}

export function operatorOverview(db, operatorId) {
  const counts = db.prepare(`SELECT count(*) AS boats,
    COALESCE(SUM(listing_status='published'),0) AS published,
    COALESCE(SUM(listing_status='pending'),0) AS pending,
    COALESCE(SUM(listing_status='draft'),0) AS drafts
    FROM boats WHERE operator_id=?`).get(operatorId);
  const rooms = db.prepare('SELECT count(*) AS n FROM rooms r JOIN boats b ON b.id=r.boat_id WHERE b.operator_id=?')
    .get(operatorId).n;
  const recent = db.prepare(`SELECT id,name,listing_status,status_reason,updated_at FROM boats
    WHERE operator_id=? ORDER BY updated_at DESC, id DESC LIMIT 5`).all(operatorId).map(row => ({ ...row }));
  return { ...counts, rooms, ...operatorActivity(db, operatorId), recent };
}

/** The full record shown to the owner and to administrators, including unpublished and past items. */
export function boatRecord(app, boatId) {
  const { db } = app;
  const boat = db.prepare(`SELECT b.*, c.slug AS category_slug FROM boats b
    LEFT JOIN categories c ON c.id=b.category_id WHERE b.id=?`).get(boatId);
  if (!boat) throw notFound();
  const rows = sql => db.prepare(sql).all(boatId);
  const destinations = db.prepare(`SELECT d.slug FROM trip_destinations td JOIN destinations d ON d.id=td.destination_id
    WHERE td.trip_id=? ORDER BY td.sequence,d.sort_order`);
  const copy = (row, names) => Object.fromEntries(names.map(name => [name, row[name]]));
  return {
    ...copy(boat, ['id', 'slug', 'name', 'tagline', 'description', 'location', 'total_capacity', 'decks',
      'bathroom_info', 'dining_info', 'highlights', 'child_policy', 'extra_guest_policy', 'cancellation_policy',
      'source_url', 'theme', 'listing_status', 'status_reason', 'submitted_at', 'approved_at', 'created_at',
      'updated_at']),
    category: boat.category_slug ?? '',
    is_demo: Boolean(boat.is_demo),
    featured: Boolean(boat.featured),
    edited_after_review: Boolean(boat.edited_after_review),
    facilities: rows(`SELECT f.slug FROM boat_facilities bf JOIN facilities f ON f.id=bf.facility_id
      WHERE bf.boat_id=? ORDER BY f.sort_order,f.id`).map(row => row.slug),
    rooms: rows('SELECT * FROM rooms WHERE boat_id=? ORDER BY sort_order,id').map(room => ({
      ...copy(room, ['id', 'name', 'capacity', 'quantity', 'bed_type', 'description', 'features']),
      has_ac: Boolean(room.has_ac),
      attached_bathroom: Boolean(room.attached_bathroom),
      published: Boolean(room.published)
    })),
    trips: rows('SELECT * FROM trips WHERE boat_id=? ORDER BY sort_order,id').map(trip => ({
      ...copy(trip, ['id', 'name', 'duration_type', 'days', 'nights', 'boarding_point', 'itinerary', 'meal_plan',
        'meals_note', 'activities', 'inclusions', 'exclusions', 'extra_charges']),
      destinations: destinations.all(trip.id).map(row => row.slug),
      published: Boolean(trip.published)
    })),
    prices: rows('SELECT * FROM prices WHERE boat_id=? ORDER BY room_id,trip_id,basis,valid_date,amount,id').map(toPrice),
    schedules: rows(`SELECT id,departure_date,return_date,departure_info,notes,trip_id,hidden
      FROM departure_schedules WHERE boat_id=? ORDER BY departure_date,id`)
      .map(row => ({ ...row, hidden: Boolean(row.hidden) })),
    photos: listPhotos(app, boatId)
  };
}

function categoryId(db, slug) {
  if (!slug) return null;
  const row = db.prepare('SELECT id FROM categories WHERE slug=?').get(slug);
  if (!row) throw invalid({ category: 'Choose a category from the list' });
  return row.id;
}

function lookupIds(db, table, slugs, field) {
  const find = db.prepare(`SELECT id FROM ${table} WHERE slug=?`);
  return slugs.map(slug => {
    const row = find.get(slug);
    if (!row) throw invalid({ [field]: 'Choose from the list' });
    return row.id;
  });
}

/** Splits validated boat input into its columns and its facility list. */
function boatColumns(db, values) {
  const { category, facilities, ...columns } = values;
  if (category !== undefined) columns.category_id = categoryId(db, category);
  return { columns, facilityIds: facilities === undefined ? null : lookupIds(db, 'facilities', facilities, 'facilities') };
}

function setFacilities(db, boatId, ids) {
  db.prepare('DELETE FROM boat_facilities WHERE boat_id=?').run(boatId);
  const add = db.prepare('INSERT INTO boat_facilities (boat_id,facility_id) VALUES (?,?)');
  for (const id of ids) add.run(boatId, id);
}

export function createBoat(db, operatorId, body) {
  const values = validate(body, BOAT_RULES);
  return transaction(db, () => {
    checkLimit(db, 'boats', 'operator_id', operatorId, MAX.boats, 'boats');
    const { columns, facilityIds } = boatColumns(db, values);
    const base = slugify(columns.name) || 'boat';
    const taken = db.prepare('SELECT 1 FROM boats WHERE slug=?');
    let address = base;
    for (let n = 2; taken.get(address); n++) address = `${base}-${n}`;
    const now = Date.now();
    const id = insert(db, 'boats', {
      ...columns, operator_id: operatorId, slug: address, created_at: now, updated_at: now
    });
    setFacilities(db, id, facilityIds);
    return { id, slug: address };
  });
}

export function updateBoat(db, boat, body) {
  const values = validate(body, BOAT_RULES, { partial: true });
  if (!Object.keys(values).length) return;
  // A listing that is public, or waiting to be, cannot lose what it needed to be submitted.
  if (['pending', 'published'].includes(boat.listing_status)) {
    const emptied = ['description', 'location'].filter(name => values[name] === '');
    if (emptied.length) {
      throw invalid(Object.fromEntries(emptied.map(name => [name, 'Required while the listing is public or in review'])));
    }
  }
  transaction(db, () => {
    const { columns, facilityIds } = boatColumns(db, values);
    update(db, 'boats', boat.id, columns);
    if (facilityIds) setFacilities(db, boat.id, facilityIds);
    markEdited(db, boat.id);
  });
}

function checkSubmittable(boat, operator) {
  const fields = {};
  for (const name of ['name', 'description', 'location']) {
    if (!boat[name]) fields[name] = 'Required before submitting';
  }
  if (!operator.contact_phone && !operator.whatsapp) {
    fields.contact_phone = 'Add a phone or WhatsApp number to your profile';
  }
  if (Object.keys(fields).length) {
    throw new HttpError(400, 'Complete these details before submitting', { fields });
  }
}

/** The operator half of the listing state table. Returns the new status. */
export function changeOwnStatus(db, boat, operator, body) {
  const allowed = {
    submit: ['draft', 'rejected'],
    unpublish: ['published', 'pending'],
    archive: ['draft', 'pending', 'published', 'rejected', 'archived'],
    restore: ['archived']
  };
  const { action } = validate(body, { action: choice(Object.keys(allowed), { required: true }) });
  if (!allowed[action].includes(boat.listing_status)) {
    throw new HttpError(409, `You cannot ${action} a ${boat.listing_status} listing`, { code: 'invalid_transition' });
  }
  const now = Date.now();
  const values = { updated_at: now };
  if (action === 'submit') {
    checkSubmittable(boat, operator);
    // Approval is cleared by rejection and reinstatement, so its presence means "only unpublished".
    values.listing_status = boat.approved_at ? 'published' : 'pending';
    values.submitted_at = now;
    values.status_reason = '';
  } else {
    values.listing_status = { unpublish: 'draft', archive: 'archived', restore: 'draft' }[action];
  }
  update(db, 'boats', boat.id, values);
  return values.listing_status;
}

export function createRoom(db, boat, body) {
  const values = validate(body, ROOM_RULES);
  return transaction(db, () => {
    checkLimit(db, 'rooms', 'boat_id', boat.id, MAX.rooms, 'rooms to a boat');
    const now = Date.now();
    const { next } = db.prepare('SELECT COALESCE(MAX(sort_order),-1)+1 AS next FROM rooms WHERE boat_id=?').get(boat.id);
    const id = insert(db, 'rooms', { ...values, boat_id: boat.id, sort_order: next, created_at: now, updated_at: now });
    markEdited(db, boat.id);
    return id;
  });
}

export function updateRoom(db, room, body) {
  const values = validate(body, ROOM_RULES, { partial: true });
  if (!Object.keys(values).length) return;
  transaction(db, () => {
    update(db, 'rooms', room.id, { ...values, updated_at: Date.now() });
    markEdited(db, room.boat_id);
  });
}

export async function deleteRoom(app, room) {
  const { db } = app;
  const keys = db.prepare('SELECT storage_key FROM media WHERE room_id=?').all(room.id).map(row => row.storage_key);
  transaction(db, () => {
    db.prepare('DELETE FROM rooms WHERE id=?').run(room.id);
    markEdited(db, room.boat_id);
  });
  await deleteStored(app.storage, keys);
}

/** Fills in the usual day and night counts and rejects combinations that make no sense. */
function tripLength(trip) {
  const [days, nights] = { day: [1, 0], overnight: [2, 1], multi: [3, 2] }[trip.duration_type];
  const length = { days: trip.days ?? days, nights: trip.nights ?? nights };
  if (trip.duration_type === 'day') {
    if (length.days !== 1) throw invalid({ days: 'A day trip lasts one day' });
    if (length.nights !== 0) throw invalid({ nights: 'A day trip has no nights' });
  } else {
    if (length.nights < 1) throw invalid({ nights: 'Enter at least one night' });
    if (length.nights > length.days) throw invalid({ nights: 'Nights cannot exceed days' });
  }
  return length;
}

function setDestinations(db, tripId, ids) {
  db.prepare('DELETE FROM trip_destinations WHERE trip_id=?').run(tripId);
  const add = db.prepare('INSERT INTO trip_destinations (trip_id,destination_id,sequence) VALUES (?,?,?)');
  ids.forEach((id, sequence) => add.run(tripId, id, sequence));
}

export function createTrip(db, boat, body) {
  const { destinations, ...values } = validate(body, TRIP_RULES);
  return transaction(db, () => {
    checkLimit(db, 'trips', 'boat_id', boat.id, MAX.trips, 'trips to a boat');
    const ids = lookupIds(db, 'destinations', destinations, 'destinations');
    const now = Date.now();
    const { next } = db.prepare('SELECT COALESCE(MAX(sort_order),-1)+1 AS next FROM trips WHERE boat_id=?').get(boat.id);
    const id = insert(db, 'trips', {
      ...values, ...tripLength(values), boat_id: boat.id, sort_order: next, created_at: now, updated_at: now
    });
    setDestinations(db, id, ids);
    markEdited(db, boat.id);
    return id;
  });
}

export function updateTrip(db, trip, body) {
  const { destinations, ...values } = validate(body, TRIP_RULES, { partial: true });
  if (!Object.keys(values).length && destinations === undefined) return;
  // A cleared day or night count goes back to the usual value for the duration type.
  Object.assign(values, tripLength({ ...trip, ...values }));
  transaction(db, () => {
    update(db, 'trips', trip.id, { ...values, updated_at: Date.now() });
    if (destinations !== undefined) {
      setDestinations(db, trip.id, lookupIds(db, 'destinations', destinations, 'destinations'));
    }
    markEdited(db, trip.boat_id);
  });
}

export function deleteTrip(db, trip) {
  transaction(db, () => {
    db.prepare('DELETE FROM trips WHERE id=?').run(trip.id);
    markEdited(db, trip.boat_id);
  });
}

/** A referenced room or trip must belong to the same boat. */
function checkSameBoat(db, table, id, boatId, field, noun) {
  if (id !== null && !db.prepare(`SELECT 1 FROM ${table} WHERE id=? AND boat_id=?`).get(id, boatId)) {
    throw invalid({ [field]: `Choose a ${noun} on this boat` });
  }
}

function checkPrice(db, boatId, price) {
  checkSameBoat(db, 'rooms', price.room_id, boatId, 'room_id', 'room');
  checkSameBoat(db, 'trips', price.trip_id, boatId, 'trip_id', 'trip');
  if (price.basis === 'room' && price.room_id === null) throw invalid({ room_id: 'Choose the room this price is for' });
  if (price.basis === 'boat' && price.room_id !== null) throw invalid({ room_id: 'A whole-boat price has no room' });
  if (price.basis === 'custom' && !price.label) throw invalid({ label: 'Describe what this price covers' });
}

export function createPrice(db, boat, body) {
  const values = validate(body, PRICE_RULES);
  return transaction(db, () => {
    checkLimit(db, 'prices', 'boat_id', boat.id, MAX.prices, 'prices to a boat');
    checkPrice(db, boat.id, values);
    const now = Date.now();
    const id = insert(db, 'prices', { ...values, boat_id: boat.id, created_at: now, updated_at: now });
    markEdited(db, boat.id);
    return id;
  });
}

export function updatePrice(db, price, body) {
  const values = validate(body, PRICE_RULES, { partial: true });
  if (!Object.keys(values).length) return;
  transaction(db, () => {
    checkPrice(db, price.boat_id, { ...price, ...values });
    update(db, 'prices', price.id, { ...values, updated_at: Date.now() });
    markEdited(db, price.boat_id);
  });
}

export function deletePrice(db, price) {
  transaction(db, () => {
    db.prepare('DELETE FROM prices WHERE id=?').run(price.id);
    markEdited(db, price.boat_id);
  });
}

/** Validates the dates together; a missing return date follows from the trip's nights. */
function scheduleDates(db, boatId, schedule) {
  checkSameBoat(db, 'trips', schedule.trip_id, boatId, 'trip_id', 'trip');
  const nights = schedule.trip_id === null ? 0 : db.prepare('SELECT nights FROM trips WHERE id=?').get(schedule.trip_id).nights;
  const returns = schedule.return_date ?? addDays(schedule.departure_date, nights);
  if (returns < schedule.departure_date) throw invalid({ return_date: 'The return cannot be before the departure' });
  if (returns > addDays(schedule.departure_date, 60)) throw invalid({ return_date: 'A trip can last at most 60 days' });
  return { return_date: returns };
}

export function createSchedule(db, boat, body) {
  const values = validate(body, SCHEDULE_RULES);
  if (values.departure_date < today()) throw invalid({ departure_date: 'Choose today or a later date' });
  return transaction(db, () => {
    checkLimit(db, 'departure_schedules', 'boat_id', boat.id, MAX.schedules, 'departure dates to a boat');
    const id = insert(db, 'departure_schedules', {
      ...values, ...scheduleDates(db, boat.id, values), boat_id: boat.id, created_at: Date.now()
    });
    markEdited(db, boat.id);
    return id;
  });
}

export function updateSchedule(db, schedule, body) {
  const values = validate(body, SCHEDULE_RULES, { partial: true });
  if (!Object.keys(values).length) return;
  if (values.departure_date !== undefined && values.departure_date !== schedule.departure_date
    && values.departure_date < today()) {
    throw invalid({ departure_date: 'Choose today or a later date' });
  }
  transaction(db, () => {
    Object.assign(values, scheduleDates(db, schedule.boat_id, { ...schedule, ...values }));
    update(db, 'departure_schedules', schedule.id, values);
    markEdited(db, schedule.boat_id);
  });
}

export function deleteSchedule(db, schedule) {
  transaction(db, () => {
    db.prepare('DELETE FROM departure_schedules WHERE id=?').run(schedule.id);
    markEdited(db, schedule.boat_id);
  });
}
