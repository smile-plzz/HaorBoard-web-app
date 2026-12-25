// Carries boats, rooms, departure dates and rates from the booking prototype into the
// discovery schema. Holds, bookings and offers are not copied: they stay, untouched, in
// legacy_* tables until the owner explicitly approves dropping them.
import path from 'node:path';
import { slugify } from '../util.js';

const LEGACY_TABLES = ['boats', 'rooms', 'departures', 'departure_prices', 'holds', 'bookings', 'offers'];
const SAMPLE_BOATS = ['Neel Tara', 'Jolpoth', 'Shonar Nouka'];

function tableExists(db, name) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
}

export function isLegacy(db) {
  return tableExists(db, 'boats') &&
    db.prepare('PRAGMA table_info(boats)').all().some(column => column.name === 'departure_point');
}

export function backupLegacy(db, dataDir) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(dataDir, `backup-before-discovery-${stamp}.sqlite`);
  db.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
  return target;
}

export function renameLegacy(db) {
  for (const table of LEGACY_TABLES) {
    if (tableExists(db, table)) db.exec(`ALTER TABLE ${table} RENAME TO legacy_${table}`);
  }
}

const split = text => String(text || '').split('|').map(s => s.trim()).filter(Boolean);
const readAll = (db, table) => tableExists(db, table) ? db.prepare(`SELECT * FROM ${table}`).all() : [];

export function copyLegacy(db, { isProduction }) {
  const now = Date.now();
  const operators = {};
  const operatorFor = demo => {
    const key = demo ? 'demo' : 'unclaimed';
    operators[key] ??= Number(db.prepare(
      'INSERT INTO operators (business_name,is_demo,created_at,updated_at) VALUES (?,?,?,?)'
    ).run(demo ? 'HaorBoard demonstration' : 'Unclaimed earlier listings', demo ? 1 : 0, now, now).lastInsertRowid);
    return operators[key];
  };

  const rooms = readAll(db, 'legacy_rooms');
  const departures = readAll(db, 'legacy_departures');
  const dated = readAll(db, 'legacy_departure_prices');

  for (const boat of readAll(db, 'legacy_boats')) {
    const demo = Boolean(boat.showcase) || SAMPLE_BOATS.includes(boat.name);
    // Demonstration boats never appear publicly in production; real earlier listings
    // have no owner or contact details yet, so they wait as drafts.
    const status = demo && !isProduction && boat.published !== 0 ? 'published' : 'draft';
    let slug = slugify(boat.name) || `boat-${boat.id}`;
    const base = slug;
    const taken = db.prepare('SELECT 1 FROM boats WHERE slug=?');
    for (let n = boat.id; taken.get(slug); n++) slug = `${base}-${n}`;
    const highlights = split(boat.highlights);
    db.prepare(`INSERT INTO boats (id,operator_id,slug,name,tagline,description,location,highlights,
      source_url,theme,is_demo,listing_status,approved_at,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      boat.id, operatorFor(demo), slug, boat.name, boat.tagline || '', boat.description || '',
      boat.departure_point || '', highlights.join('\n'), boat.source_url || '', boat.theme || 'blue',
      demo ? 1 : 0, status, status === 'published' ? now : null, now, now);

    const days = Number(/(\d+)\s*day/i.exec(boat.duration || '')?.[1] ?? 2) || 1;
    const nights = Number(/(\d+)\s*night/i.exec(boat.duration || '')?.[1] ?? Math.max(days - 1, 0));
    const mealText = [...highlights, boat.inclusions || ''].join(' ').toLowerCase();
    const mealPlan = /all meals|meals included/.test(mealText) ? 'full' : /meal/.test(mealText) ? 'partial' : 'unspecified';
    const tripId = Number(db.prepare(`INSERT INTO trips (boat_id,name,duration_type,days,nights,boarding_point,
      itinerary,meal_plan,inclusions,exclusions,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      boat.id, boat.duration || 'Houseboat trip', nights === 0 ? 'day' : nights === 1 ? 'overnight' : 'multi',
      days, nights, boat.departure_point || '', boat.itinerary || '', mealPlan,
      boat.inclusions || '', boat.exclusions || '', now, now).lastInsertRowid);

    const itinerary = String(boat.itinerary || '').toLowerCase();
    let sequence = 0;
    for (const destination of db.prepare('SELECT id,name FROM destinations ORDER BY sort_order').all()) {
      const name = destination.name.toLowerCase().replace(/ (river|lake)$/, '');
      if (itinerary.includes(name)) {
        db.prepare('INSERT INTO trip_destinations (trip_id,destination_id,sequence) VALUES (?,?,?)')
          .run(tripId, destination.id, sequence++);
      }
    }

    const facilityText = highlights.join(' ').toLowerCase();
    for (const [word, facility] of [['rooftop', 'rooftop'], ['lounge', 'lounge'], ['guide', 'guide']]) {
      if (facilityText.includes(word)) {
        db.prepare('INSERT OR IGNORE INTO boat_facilities (boat_id,facility_id) SELECT ?,id FROM facilities WHERE slug=?')
          .run(boat.id, facility);
      }
    }

    for (const room of rooms.filter(r => r.boat_id === boat.id)) {
      const features = split(room.features);
      const text = [...features, ...highlights].join(' ');
      db.prepare(`INSERT INTO rooms (id,boat_id,name,capacity,has_ac,attached_bathroom,features,published,
        created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`).run(
        room.id, boat.id, room.name, room.capacity, /\bAC\b/.test(text) ? 1 : 0,
        /attached (wash|bath)room/i.test(text) ? 1 : 0, features.join('\n'),
        room.published === 0 ? 0 : 1, now, now);
      db.prepare('INSERT INTO prices (boat_id,room_id,basis,amount,created_at,updated_at) VALUES (?,?,?,?,?,?)')
        .run(boat.id, room.id, 'person', room.price_per_person, now, now);
    }

    for (const departure of departures.filter(d => d.boat_id === boat.id)) {
      db.prepare(`INSERT INTO departure_schedules (boat_id,trip_id,departure_date,return_date,hidden,created_at)
        VALUES (?,?,?,?,?,?)`).run(boat.id, tripId, departure.departure_date, departure.return_date,
        departure.status === 'open' ? 0 : 1, now);
      for (const rate of dated.filter(p => p.departure_id === departure.id)) {
        if (!rooms.some(r => r.id === rate.room_id && r.boat_id === boat.id)) continue;
        db.prepare(`INSERT INTO prices (boat_id,room_id,basis,amount,valid_date,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?)`).run(boat.id, rate.room_id, 'person', rate.price_per_person,
          departure.departure_date, now, now);
      }
    }
  }
}
