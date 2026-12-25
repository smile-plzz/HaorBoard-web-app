// Public search and boat detail. Everything returned here is visible to anyone, except
// getPreviewBoat, whose caller checks ownership.
import { BASES, toPrice } from './pricing.js';
import { isDate, today } from '../util.js';
import { likePattern } from './validation.js';

export const DURATION_TYPES = ['day', 'overnight', 'multi'];
export const MEAL_PLANS = ['unspecified', 'none', 'partial', 'full'];
const MEAL_FILTERS = ['full', 'partial', 'any'];
const SORTS = ['recommended', 'price_asc', 'price_desc', 'capacity', 'newest'];
const PAGE_SIZE = 12;
const SLUG = /^[a-z0-9-]{1,60}$/;

const FROM = `FROM boats b JOIN operators o ON o.id=b.operator_id LEFT JOIN users u ON u.id=o.user_id`;
const PUBLIC = `b.listing_status='published' AND (o.user_id IS NULL OR u.status='active')`;
const CAPACITY = `COALESCE(b.total_capacity,
  (SELECT SUM(r.capacity*r.quantity) FROM rooms r WHERE r.boat_id=b.id AND r.published=1))`;
const BASIS_ORDER = `CASE p.basis ${BASES.map((basis, i) => `WHEN '${basis}' THEN ${i}`).join(' ')} END`;
/** A schedule or price tied to an unpublished trip is not public. */
const PUBLIC_TRIP = column => `(${column} IS NULL OR EXISTS(SELECT 1 FROM trips t WHERE t.id=${column} AND t.published=1))`;
const PUBLIC_ROOM = column => `(${column} IS NULL OR EXISTS(SELECT 1 FROM rooms r WHERE r.id=${column} AND r.published=1))`;

const splitLines = value => value ? value.split('\n').filter(Boolean) : [];

/** node:sqlite rejects parameters the statement does not use, so pass only those it names. */
const bound = (sql, params) => Object.fromEntries(
  Object.entries(params).filter(([name]) => new RegExp(`:${name}\\b`).test(sql)));
const all = (db, sql, params) => db.prepare(sql).all(bound(sql, params));
const get = (db, sql, params) => db.prepare(sql).get(bound(sql, params));

/**
 * Normalizes search parameters. Unset values are '' (facility is []), so the result can be put
 * back into URLSearchParams and parsed again without change. Invalid values are dropped.
 */
export function parseFilters(params) {
  const read = name => (params.get(name) ?? '').trim();
  const oneOf = (name, values, fallback = '') => values.includes(read(name)) ? read(name) : fallback;
  const number = (name, min, max) => {
    const value = read(name);
    return /^\d{1,9}$/.test(value) && Number(value) >= min && Number(value) <= max ? Number(value) : '';
  };
  const slug = name => SLUG.test(read(name)) ? read(name) : '';
  return {
    q: read('q').replace(/\s+/g, ' ').slice(0, 80).trim(),
    basis: oneOf('basis', BASES, 'person'),
    price_min: number('price_min', 0, 100_000_000),
    price_max: number('price_max', 0, 100_000_000),
    guests: number('guests', 1, 1000),
    room_capacity: number('room_capacity', 1, 100),
    category: slug('category'),
    ac: oneOf('ac', ['yes', 'no']),
    facility: [...new Set(params.getAll('facility').flatMap(value => value.split(','))
      .map(value => value.trim()).filter(value => SLUG.test(value)))].slice(0, 20),
    duration: oneOf('duration', DURATION_TYPES),
    destination: slug('destination'),
    meals: oneOf('meals', MEAL_FILTERS),
    date: isDate(read('date')) ? read('date') : '',
    sort: oneOf('sort', SORTS, 'recommended'),
    page: number('page', 1, 100_000) || 1
  };
}

/**
 * The SQL shared by filtering and card building. `tripMatch` describes the single trip that must
 * satisfy duration, destination, meals and date together.
 */
function criteria(db, filters) {
  const params = { today: today() };
  const known = (table, slug) => Boolean(db.prepare(`SELECT 1 FROM ${table} WHERE slug=?`).get(slug));
  const where = [PUBLIC];
  const trip = ['t.boat_id=b.id', 't.published=1'];
  let tripFiltered = false;

  if (filters.duration) {
    params.duration = filters.duration;
    trip.push('t.duration_type=:duration');
    tripFiltered = true;
  }
  if (filters.destination && known('destinations', filters.destination)) {
    params.destination = filters.destination;
    trip.push(`EXISTS(SELECT 1 FROM trip_destinations td JOIN destinations d ON d.id=td.destination_id
      WHERE td.trip_id=t.id AND d.slug=:destination)`);
    tripFiltered = true;
  }
  if (filters.meals === 'any') {
    trip.push(`t.meal_plan IN ('partial','full')`);
    tripFiltered = true;
  } else if (filters.meals) {
    params.meals = filters.meals;
    trip.push('t.meal_plan=:meals');
    tripFiltered = true;
  }

  const departs = `FROM departure_schedules s WHERE s.boat_id=b.id AND s.hidden=0
    AND s.departure_date=:date AND s.departure_date>=:today`;
  if (filters.date) {
    params.date = filters.date;
    trip.push(`EXISTS(SELECT 1 ${departs} AND (s.trip_id IS NULL OR s.trip_id=t.id))`);
  }
  const tripMatch = trip.join(' AND ');
  if (tripFiltered) where.push(`EXISTS(SELECT 1 FROM trips t WHERE ${tripMatch})`);
  else if (filters.date) where.push(`EXISTS(SELECT 1 ${departs} AND ${PUBLIC_TRIP('s.trip_id')})`);

  // Public prices that apply to this search. A dated price replaces the undated one it matches.
  const forTrip = tripFiltered || filters.date
    ? `(p.trip_id IS NULL OR EXISTS(SELECT 1 FROM trips t WHERE t.id=p.trip_id AND ${tripMatch}))`
    : PUBLIC_TRIP('p.trip_id');
  const forDate = filters.date
    ? `(p.valid_date=:date OR (p.valid_date IS NULL AND NOT EXISTS(SELECT 1 FROM prices x
        WHERE x.boat_id=p.boat_id AND x.valid_date=:date AND +x.basis=p.basis AND x.label=p.label
          AND x.room_id IS p.room_id AND x.trip_id IS p.trip_id)))`
    : 'p.valid_date IS NULL';
  const priceWhere = `p.boat_id=b.id AND ${PUBLIC_ROOM('p.room_id')} AND ${forTrip} AND ${forDate}`;

  String(filters.q || '').split(' ').filter(Boolean).slice(0, 5).forEach((term, i) => {
    const name = `q${i}`;
    params[name] = likePattern(term);
    const like = column => `${column} LIKE :${name} ESCAPE '\\'`;
    where.push(`(${['b.name', 'b.tagline', 'b.location', 'b.description', 'o.business_name'].map(like).join(' OR ')}
      OR EXISTS(SELECT 1 FROM trips t JOIN trip_destinations td ON td.trip_id=t.id
        JOIN destinations d ON d.id=td.destination_id WHERE t.boat_id=b.id AND t.published=1 AND ${like('d.name')}))`);
  });
  if (filters.category && known('categories', filters.category)) {
    params.category = filters.category;
    where.push('b.category_id=(SELECT id FROM categories WHERE slug=:category)');
  }
  if (filters.ac) {
    where.push(`${filters.ac === 'yes' ? '' : 'NOT '}EXISTS(SELECT 1 FROM rooms r
      WHERE r.boat_id=b.id AND r.published=1 AND r.has_ac=1)`);
  }
  (filters.facility || []).filter(slug => known('facilities', slug)).forEach((slug, i) => {
    params[`f${i}`] = slug;
    where.push(`EXISTS(SELECT 1 FROM boat_facilities bf JOIN facilities f ON f.id=bf.facility_id
      WHERE bf.boat_id=b.id AND f.slug=:f${i})`);
  });
  if (filters.guests) {
    params.guests = filters.guests;
    where.push(`${CAPACITY}>=:guests`);
  }
  if (filters.room_capacity) {
    params.room_capacity = filters.room_capacity;
    where.push(`EXISTS(SELECT 1 FROM rooms r WHERE r.boat_id=b.id AND r.published=1 AND r.capacity>=:room_capacity)`);
  }

  return {
    params: { ...params, basis: filters.basis },
    where: where.join(' AND '),
    priceWhere,
    tripMatch: tripFiltered || filters.date ? tripMatch : null
  };
}

function coverUrl(app, boatId) {
  const row = app.db.prepare(`SELECT m.storage_key FROM media m LEFT JOIN rooms r ON r.id=m.room_id
    WHERE m.boat_id=? AND (m.room_id IS NULL OR r.published=1)
    ORDER BY (m.room_id IS NOT NULL), r.sort_order, r.id, m.is_cover DESC, m.sort_order, m.id LIMIT 1`).get(boatId);
  return row ? app.storage.url(row.storage_key) : null;
}

const roomSummary = (db, boatId) => db.prepare(`SELECT COALESCE(SUM(quantity),0) AS room_count,
  MAX(capacity) AS max_room_capacity, COALESCE(MAX(has_ac),0) AS has_ac
  FROM rooms WHERE boat_id=? AND published=1`).get(boatId);

function buildCard(app, boatId, search) {
  const { db } = app;
  const params = { ...search.params, id: boatId };
  const boat = db.prepare(`SELECT b.id,b.slug,b.name,b.tagline,b.location,b.total_capacity,b.is_demo,b.featured,b.theme,
    o.business_name, c.slug AS category_slug, c.name AS category_name
    FROM boats b JOIN operators o ON o.id=b.operator_id LEFT JOIN categories c ON c.id=b.category_id
    WHERE b.id=?`).get(boatId);
  const rooms = roomSummary(db, boatId);

  const priced = `SELECT p.* FROM prices p, boats b WHERE b.id=:id AND ${search.priceWhere}`;
  const price = get(db, `${priced} AND +p.basis=:basis ORDER BY p.amount,p.id LIMIT 1`, params);
  const other = price ? null : get(db, `${priced} ORDER BY ${BASIS_ORDER},p.amount,p.id LIMIT 1`, params);

  const tripSql = match => `SELECT t.days,t.nights,t.duration_type AS type FROM trips t, boats b
    WHERE b.id=:id AND ${match} ORDER BY t.sort_order,t.id LIMIT 1`;
  const trip = (search.tripMatch && get(db, tripSql(search.tripMatch), params))
    || get(db, tripSql('t.boat_id=b.id AND t.published=1'), params);

  const next = db.prepare(`SELECT MIN(s.departure_date) AS date FROM departure_schedules s
    WHERE s.boat_id=? AND s.hidden=0 AND s.departure_date>=? AND ${PUBLIC_TRIP('s.trip_id')}`)
    .get(boatId, params.today);

  return {
    id: boat.id,
    slug: boat.slug,
    name: boat.name,
    tagline: boat.tagline,
    location: boat.location,
    category: boat.category_slug ? { slug: boat.category_slug, name: boat.category_name } : null,
    total_capacity: boat.total_capacity,
    room_count: rooms.room_count,
    max_room_capacity: rooms.max_room_capacity,
    has_ac: Boolean(rooms.has_ac),
    is_demo: Boolean(boat.is_demo),
    featured: Boolean(boat.featured),
    theme: boat.theme,
    cover: coverUrl(app, boatId),
    operator_name: boat.business_name,
    price: price ? toPrice(price) : null,
    other_price: other ? toPrice(other) : null,
    duration: trip ? { days: trip.days, nights: trip.nights, type: trip.type } : null,
    next_date: next.date
  };
}

/**
 * One row per matching listing with the values needed to sort it. Price limits are applied later.
 * `+p.basis` keeps SQLite on the per-boat index; the (basis, amount) index would scan every price per boat.
 */
function matches(db, search) {
  return all(db, `SELECT b.id, b.featured, b.created_at, ${CAPACITY} AS capacity,
    (SELECT MIN(p.amount) FROM prices p WHERE ${search.priceWhere} AND +p.basis=:basis) AS amount,
    EXISTS(SELECT 1 FROM media m WHERE m.boat_id=b.id AND ${PUBLIC_ROOM('m.room_id')}) AS has_photo
    ${FROM} WHERE ${search.where}`, search.params);
}

/** Orders by `value`, keeping listings without one at the end in either direction. */
const byValue = (value, direction) => (a, b) => {
  if (a[value] === null || b[value] === null) return (a[value] === null) - (b[value] === null);
  return (a[value] - b[value]) * direction;
};
const newest = (a, b) => b.created_at - a.created_at || b.id - a.id;
const then = (...comparers) => (a, b) => {
  for (const compare of comparers) {
    const result = compare(a, b);
    if (result) return result;
  }
  return 0;
};

const ORDER = {
  recommended: then((a, b) => b.featured - a.featured, (a, b) => b.has_photo - a.has_photo,
    (a, b) => (b.amount !== null) - (a.amount !== null), newest),
  price_asc: then(byValue('amount', 1), newest),
  price_desc: then(byValue('amount', -1), newest),
  capacity: then(byValue('capacity', -1), newest),
  newest
};

export function searchBoats(app, input = {}) {
  const filters = { ...parseFilters(new URLSearchParams()), ...input };
  const search = criteria(app.db, filters);
  let rows = matches(app.db, search);

  const min = filters.price_min === '' ? null : filters.price_min;
  const max = filters.price_max === '' ? null : filters.price_max;
  let excluded = 0;
  if (min !== null || max !== null) {
    const priced = rows.filter(row => row.amount !== null);
    excluded = rows.length - priced.length;
    rows = priced.filter(row => (min === null || row.amount >= min) && (max === null || row.amount <= max));
  }
  rows.sort(ORDER[filters.sort] || ORDER.recommended);

  const start = (filters.page - 1) * PAGE_SIZE;
  return {
    items: rows.slice(start, start + PAGE_SIZE).map(row => buildCard(app, row.id, search)),
    total: rows.length,
    page: filters.page,
    pages: Math.max(1, Math.ceil(rows.length / PAGE_SIZE)),
    basis: filters.basis,
    excluded_by_basis: excluded
  };
}

/** Featured listings first, then the newest. */
export function featuredBoats(app, limit) {
  const search = criteria(app.db, parseFilters(new URLSearchParams()));
  return matches(app.db, search)
    .sort(then((a, b) => b.featured - a.featured, newest))
    .slice(0, Math.max(0, limit))
    .map(row => buildCard(app, row.id, search));
}

export function getMeta(db) {
  const list = sql => db.prepare(sql).all().map(row => ({ ...row }));
  return {
    categories: list('SELECT slug,name FROM categories ORDER BY sort_order,id'),
    facilities: list('SELECT slug,name,category FROM facilities ORDER BY sort_order,id'),
    destinations: list('SELECT slug,name,location,description FROM destinations ORDER BY sort_order,id'),
    bases: [...BASES],
    meal_plans: [...MEAL_PLANS],
    duration_types: [...DURATION_TYPES]
  };
}

/**
 * Photographs of one boat: the boat gallery first, then each room's, in display order. Each of those
 * groups has exactly one cover: the chosen photograph, otherwise the first.
 */
export function listPhotos(app, boatId) {
  const rows = app.db.prepare(`SELECT id,room_id,storage_key,caption,is_cover FROM media
    WHERE boat_id=? ORDER BY room_id IS NOT NULL, room_id, sort_order, id`).all(boatId);
  const covers = new Map();
  for (const row of rows) {
    const current = covers.get(row.room_id);
    if (!current || (row.is_cover && !current.is_cover)) covers.set(row.room_id, row);
  }
  return rows.map(row => ({
    id: row.id,
    url: app.storage.url(row.storage_key),
    caption: row.caption,
    is_cover: covers.get(row.room_id) === row,
    room_id: row.room_id
  }));
}

function buildDetail(app, boatId) {
  const { db } = app;
  const boat = db.prepare(`SELECT b.*, o.business_name, o.description AS operator_description, o.operating_location,
    o.contact_phone, o.whatsapp, o.is_demo AS operator_is_demo, c.slug AS category_slug, c.name AS category_name
    FROM boats b JOIN operators o ON o.id=b.operator_id LEFT JOIN categories c ON c.id=b.category_id
    WHERE b.id=?`).get(boatId);
  if (!boat) return null;
  const now = today();
  const photos = listPhotos(app, boatId);
  const photosOf = roomId => photos.filter(photo => photo.room_id === roomId)
    .map(({ id, url, caption, is_cover }) => ({ id, url, caption, is_cover }));
  const prices = db.prepare(`SELECT p.* FROM prices p WHERE p.boat_id=? AND (p.valid_date IS NULL OR p.valid_date>=?)
    AND ${PUBLIC_ROOM('p.room_id')} AND ${PUBLIC_TRIP('p.trip_id')}
    ORDER BY ${BASIS_ORDER}, p.valid_date IS NOT NULL, p.valid_date, p.amount, p.id`).all(boatId, now);
  const pricesOf = (roomId, tripId) => prices
    .filter(price => roomId ? price.room_id === roomId : !price.room_id && price.trip_id === tripId)
    .map(toPrice);

  const rooms = db.prepare('SELECT * FROM rooms WHERE boat_id=? AND published=1 ORDER BY sort_order,id').all(boatId)
    .map(room => ({
      id: room.id,
      name: room.name,
      capacity: room.capacity,
      quantity: room.quantity,
      bed_type: room.bed_type,
      has_ac: Boolean(room.has_ac),
      attached_bathroom: Boolean(room.attached_bathroom),
      description: room.description,
      features: splitLines(room.features),
      photos: photosOf(room.id),
      prices: pricesOf(room.id, null)
    }));

  const destinations = db.prepare(`SELECT d.slug,d.name FROM trip_destinations td
    JOIN destinations d ON d.id=td.destination_id WHERE td.trip_id=? ORDER BY td.sequence,d.sort_order`);
  const trips = db.prepare('SELECT * FROM trips WHERE boat_id=? AND published=1 ORDER BY sort_order,id').all(boatId)
    .map(trip => ({
      id: trip.id,
      name: trip.name,
      duration_type: trip.duration_type,
      days: trip.days,
      nights: trip.nights,
      boarding_point: trip.boarding_point,
      itinerary: trip.itinerary,
      meal_plan: trip.meal_plan,
      meals_note: trip.meals_note,
      activities: trip.activities,
      inclusions: trip.inclusions,
      exclusions: trip.exclusions,
      extra_charges: trip.extra_charges,
      destinations: destinations.all(trip.id).map(row => ({ ...row })),
      prices: pricesOf(null, trip.id)
    }));

  const summary = roomSummary(db, boatId);
  const demo = Boolean(boat.is_demo || boat.operator_is_demo);
  return {
    id: boat.id,
    slug: boat.slug,
    name: boat.name,
    tagline: boat.tagline,
    description: boat.description,
    location: boat.location,
    category: boat.category_slug ? { slug: boat.category_slug, name: boat.category_name } : null,
    total_capacity: boat.total_capacity,
    room_count: summary.room_count,
    decks: boat.decks,
    bathroom_info: boat.bathroom_info,
    dining_info: boat.dining_info,
    highlights: splitLines(boat.highlights),
    child_policy: boat.child_policy,
    extra_guest_policy: boat.extra_guest_policy,
    cancellation_policy: boat.cancellation_policy,
    source_url: boat.source_url,
    theme: boat.theme,
    is_demo: Boolean(boat.is_demo),
    featured: Boolean(boat.featured),
    listing_status: boat.listing_status,
    updated_at: boat.updated_at,
    operator: {
      business_name: boat.business_name,
      description: boat.operator_description,
      operating_location: boat.operating_location
    },
    contact: {
      phone: (!demo && boat.contact_phone) || null,
      whatsapp: (!demo && boat.whatsapp.replace(/\D/g, '')) || null
    },
    facilities: db.prepare(`SELECT f.slug,f.name,f.category FROM boat_facilities bf JOIN facilities f
      ON f.id=bf.facility_id WHERE bf.boat_id=? ORDER BY f.sort_order,f.id`).all(boatId).map(row => ({ ...row })),
    photos: photosOf(null),
    rooms,
    trips,
    prices: pricesOf(null, null),
    schedules: db.prepare(`SELECT s.id,s.departure_date,s.return_date,s.departure_info,s.notes,s.trip_id
      FROM departure_schedules s WHERE s.boat_id=? AND s.hidden=0 AND s.departure_date>=?
      AND ${PUBLIC_TRIP('s.trip_id')} ORDER BY s.departure_date,s.id`).all(boatId, now).map(row => ({ ...row }))
  };
}

/** The id of a publicly visible listing, or null. */
export function publicBoatId(db, slug) {
  return db.prepare(`SELECT b.id ${FROM} WHERE b.slug=? AND ${PUBLIC}`).get(slug)?.id ?? null;
}

export function getPublicBoat(app, slug) {
  const id = publicBoatId(app.db, slug);
  return id ? buildDetail(app, id) : null;
}

/** Any status. The caller must check that the viewer may see this boat. */
export function getPreviewBoat(app, id) {
  return buildDetail(app, id);
}

export function publicListingSlugs(db) {
  return db.prepare(`SELECT b.slug,b.updated_at,b.is_demo ${FROM} WHERE ${PUBLIC} ORDER BY b.id`).all()
    .map(row => ({ slug: row.slug, updated_at: row.updated_at, is_demo: Boolean(row.is_demo) }));
}
