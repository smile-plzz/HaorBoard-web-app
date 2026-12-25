// Demonstration listings. Everything here is marked is_demo and carries no contact numbers.
import { transaction } from './index.js';
import { today } from '../util.js';

const OPERATOR_NAME = 'HaorBoard demonstration';
const PRICE_LABEL = 'Illustrative demonstration price';
const ILLUSTRATIVE_EXTRAS = 'Entry fees, travel to and from the ghat and personal expenses are not part of this illustrative price.';

const invented = name => `${name} is an invented houseboat that shows how a HaorBoard listing looks. ` +
  'The boat does not exist, and its rooms, prices and dates are illustrative.';

/** Each entry of `departures` advertises `count` dates, `every` days apart, starting `first` days from today. */
const BOATS = [
  {
    slug: 'neel-tara', name: 'Neel Tara', category: 'premium', theme: 'blue',
    tagline: 'A slower way to see the haor',
    description: `${invented('Neel Tara')} It is pictured as a wide-decked boat with warm meals and quiet mornings on the water.`,
    location: 'Saheb Bari Ghat, Sunamganj', totalCapacity: 16, decks: 2,
    bathroomInfo: 'Each cabin has its own washroom.',
    diningInfo: 'Meals are cooked on board and served in a shared dining area.',
    highlights: ['Open rooftop', 'Meals on the overnight trip', 'Washroom in every cabin'],
    facilities: ['rooftop', 'dining-area', 'onboard-cook', 'drinking-water', 'charging-points', 'generator', 'life-jackets'],
    rooms: [
      { key: 'couple', name: 'Couple cabin', capacity: 2, quantity: 4, bed: 'One double bed', ac: 0, bath: 1,
        features: ['Window view'] },
      { key: 'family', name: 'Family cabin', capacity: 4, quantity: 2, bed: 'Two double beds', ac: 0, bath: 1,
        features: ['Window view', 'Upper deck'] }
    ],
    trips: [
      { key: 'overnight', name: 'One-night Tanguar Haor trip', type: 'overnight', days: 2, nights: 1, mealPlan: 'full',
        itinerary: 'Illustrative route: board in the morning, cross Tanguar Haor, moor overnight near Tekerghat, visit Niladri Lake and return the next afternoon.',
        mealsNote: 'Breakfast, lunch, dinner and evening snacks in this example.',
        activities: 'Time on the rooftop, a stop at Niladri Lake.',
        inclusions: 'Cabin, meals and boat travel on the route.',
        destinations: ['tanguar-haor', 'tekerghat', 'niladri-lake'] }
    ],
    prices: [
      { room: 'couple', basis: 'person', amount: 6500 },
      { room: 'family', basis: 'person', amount: 5800 }
    ],
    departures: [{ trip: 'overnight', first: 5, every: 7, count: 10 }]
  },
  {
    slug: 'jolpoth', name: 'Jolpoth', category: 'budget', theme: 'green',
    tagline: 'Made for groups and long conversations',
    description: `${invented('Jolpoth')} It is pictured as a simple shared boat for groups, with private cabins and a rooftop lounge.`,
    location: 'Saheb Bari Ghat, Sunamganj', totalCapacity: 20, decks: 2,
    bathroomInfo: 'Shared washrooms on the lower deck.',
    diningInfo: 'Local dishes prepared on board.',
    highlights: ['Room for groups', 'Local meals', 'Rooftop lounge'],
    facilities: ['rooftop', 'lounge', 'music-system', 'dining-area', 'onboard-cook', 'drinking-water',
      'solar-power', 'life-jackets', 'first-aid'],
    rooms: [
      { key: 'twin', name: 'Twin cabin', capacity: 2, quantity: 4, bed: 'Two single beds', ac: 0, bath: 0,
        features: ['Fan'] },
      { key: 'group', name: 'Group cabin', capacity: 6, quantity: 2, bed: 'Floor bedding', ac: 0, bath: 0,
        features: ['Fan', 'Extra floor space'] }
    ],
    trips: [
      { key: 'day', name: 'Tanguar Haor day trip', type: 'day', days: 1, nights: 0, mealPlan: 'partial',
        itinerary: 'Illustrative route: a daytime run on Tanguar Haor, returning to the same ghat before evening.',
        mealsNote: 'Lunch and tea in this example.',
        activities: 'Time on the rooftop.',
        inclusions: 'Boat travel on the route, lunch and tea.',
        destinations: ['tanguar-haor'] },
      { key: 'overnight', name: 'One-night haor and river trip', type: 'overnight', days: 2, nights: 1, mealPlan: 'full',
        itinerary: 'Illustrative route: Tanguar Haor on the first day, then Barek Tila, the Jadukata River and Shimul Bagan before returning.',
        mealsNote: 'All main meals and snacks in this example.',
        activities: 'Sightseeing stops along the river.',
        inclusions: 'Cabin, meals and boat travel on the route.',
        destinations: ['tanguar-haor', 'barek-tila', 'jadukata-river', 'shimul-bagan'] }
    ],
    prices: [
      { trip: 'day', basis: 'person', amount: 1800 },
      { room: 'twin', trip: 'overnight', basis: 'room', amount: 9000, guests: 2 },
      { room: 'group', trip: 'overnight', basis: 'room', amount: 21000, guests: 6 }
    ],
    departures: [
      { trip: 'overnight', first: 6, every: 7, count: 10 },
      { trip: 'day', first: 9, every: 14, count: 5 }
    ]
  },
  {
    slug: 'shonar-nouka', name: 'Shonar Nouka', category: 'luxury', theme: 'gold',
    tagline: 'A little more room to unwind',
    description: `${invented('Shonar Nouka')} It is pictured as a whole-boat hire with air-conditioned cabins and unhurried time on the water.`,
    location: 'Tahirpur Ghat, Sunamganj', totalCapacity: 12, decks: 2,
    bathroomInfo: 'Each cabin has its own washroom.',
    diningInfo: 'An onboard cook and a covered dining area.',
    highlights: ['Whole-boat hire', 'Air-conditioned cabins', 'Spacious deck'],
    facilities: ['rooftop', 'lounge', 'dining-area', 'onboard-cook', 'drinking-water', 'wifi',
      'charging-points', 'generator', 'life-jackets', 'first-aid', 'guide'],
    rooms: [
      { key: 'deluxe', name: 'Deluxe AC cabin', capacity: 2, quantity: 4, bed: 'One double bed', ac: 1, bath: 1,
        features: ['Window view'] },
      { key: 'suite', name: 'Family AC suite', capacity: 4, quantity: 1, bed: 'Two double beds', ac: 1, bath: 1,
        features: ['Sitting corner'] }
    ],
    trips: [
      { key: 'overnight', name: 'Private one-night haor trip', type: 'overnight', days: 2, nights: 1, mealPlan: 'full',
        itinerary: 'Illustrative route: Tanguar Haor, an overnight mooring near Tekerghat and Niladri Lake in the morning.',
        mealsNote: 'All main meals and snacks in this example.',
        activities: 'Guided stops and time on the deck.',
        inclusions: 'The whole boat, meals and a local guide.',
        destinations: ['tanguar-haor', 'tekerghat', 'niladri-lake'] },
      { key: 'multi', name: 'Private two-night haor and hills trip', type: 'multi', days: 3, nights: 2, mealPlan: 'full',
        itinerary: 'Illustrative route: Tanguar Haor, Tekerghat and Niladri Lake, then Barek Tila and the Jadukata River before returning.',
        mealsNote: 'All main meals and snacks in this example.',
        activities: 'Guided stops and time on the deck.',
        inclusions: 'The whole boat, meals and a local guide.',
        destinations: ['tanguar-haor', 'tekerghat', 'niladri-lake', 'barek-tila', 'jadukata-river'] }
    ],
    prices: [
      { trip: 'overnight', basis: 'boat', amount: 60000, guests: 12 },
      { trip: 'multi', basis: 'boat', amount: 110000, guests: 12 }
    ],
    departures: [
      { trip: 'overnight', first: 12, every: 14, count: 5 },
      { trip: 'multi', first: 19, every: 14, count: 5 }
    ]
  },
  {
    // A real boat name, so: no category, no invented departure dates and no unsourced facilities.
    slug: 'nautilus', name: 'Nautilus', category: null, theme: 'blue', exactSlug: true,
    tagline: 'Independent demonstration, not approved by the operator',
    description: 'This is an independent demonstration made by HaorBoard. It is not the Nautilus operator’s listing, ' +
      'and the operator has not approved it. It draws on the public BD Cruise listing, which describes an ' +
      'air-conditioned houseboat with attached washrooms, a lobby, rooftop space, a boat manager and a cook. ' +
      'The rooms and rates shown here are illustrative. Ask the operator for current details.',
    location: 'Saheb Bari Ghat, Sunamganj', totalCapacity: null, decks: null,
    bathroomInfo: 'The public source describes attached washrooms.',
    diningInfo: 'The public source describes a cook and a rooftop dining area.',
    highlights: ['AC cabins in the public description', 'Attached washrooms in the public description', 'Rooftop space'],
    facilities: ['rooftop', 'lounge', 'dining-area', 'onboard-cook'],
    sourceUrl: 'https://www.bdcruise.com/nautilus/',
    rooms: [
      ['cabin-c', 'Cabin C (illustrative)', 4],
      ['cabin-b', 'Cabin B (illustrative)', 5],
      ['cabin-a', 'Cabin A (illustrative)', 6],
      ['penthouse', 'Penthouse (illustrative)', 8]
    ].map(([key, name, capacity]) => ({
      key, name, capacity, quantity: 1, bed: '', ac: 1, bath: 1, features: ['Illustrative room entry'],
      description: 'An example entry, not the boat’s actual room inventory or layout.'
    })),
    trips: [
      { key: 'example', name: 'Two-day, one-night example trip', type: 'overnight', days: 2, nights: 1,
        mealPlan: 'unspecified',
        itinerary: 'Example from the public source: leave Sunamganj in the morning and return the next evening, ' +
          'with Tanguar Haor, Tekerghat, Niladri Lake, the Jadukata River and Shimul Bagan. ' +
          'Stops and access need to be confirmed with the operator.',
        mealsNote: 'The public source describes meals and snacks.',
        activities: 'Sightseeing as described by the public source.',
        inclusions: 'The public example describes cabin accommodation, meals and snacks, sightseeing and onboard staff.',
        exclusions: 'Travel to and from Sunamganj and personal expenses, according to the public example.',
        extraCharges: '',
        destinations: ['tanguar-haor', 'tekerghat', 'niladri-lake', 'jadukata-river', 'shimul-bagan'] }
    ],
    prices: [{ trip: 'example', basis: 'person', amount: 15000, label: 'Illustrative rate, not a Nautilus quotation' }],
    departures: []
  }
];

const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

function demoOperator(db, now) {
  const existing = db.prepare('SELECT id FROM operators WHERE is_demo=1 AND user_id IS NULL AND business_name=?')
    .get(OPERATOR_NAME);
  if (existing) return existing.id;
  return Number(db.prepare(`INSERT INTO operators (business_name,description,operating_location,is_demo,created_at,updated_at)
    VALUES (?,?,?,1,?,?)`).run(
    OPERATOR_NAME, 'Example listings maintained by HaorBoard. They have no contact numbers.', 'Sunamganj', now, now
  ).lastInsertRowid);
}

/** A free slug for an invented boat; null when a real listing already holds a name we must not imitate. */
function freeSlug(db, boat) {
  const taken = slug => db.prepare('SELECT 1 FROM boats WHERE slug=?').get(slug);
  if (!taken(boat.slug)) return boat.slug;
  if (boat.exactSlug) return null;
  let slug = `${boat.slug}-demo`;
  for (let n = 2; taken(slug); n++) slug = `${boat.slug}-demo-${n}`;
  return slug;
}

function addBoat(db, boat, operatorId, now, start) {
  const slug = freeSlug(db, boat);
  if (!slug) return;
  const category = boat.category ? db.prepare('SELECT id FROM categories WHERE slug=?').get(boat.category) : null;
  const boatId = Number(db.prepare(`INSERT INTO boats (operator_id,slug,name,tagline,description,category_id,location,
    total_capacity,decks,bathroom_info,dining_info,highlights,source_url,theme,is_demo,listing_status,approved_at,
    created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,'published',?,?,?)`).run(
    operatorId, slug, boat.name, boat.tagline, boat.description, category?.id ?? null, boat.location,
    boat.totalCapacity, boat.decks, boat.bathroomInfo, boat.diningInfo, boat.highlights.join('\n'),
    boat.sourceUrl || '', boat.theme, now, now, now).lastInsertRowid);

  for (const facility of boat.facilities) {
    db.prepare('INSERT OR IGNORE INTO boat_facilities (boat_id,facility_id) SELECT ?,id FROM facilities WHERE slug=?')
      .run(boatId, facility);
  }

  const rooms = new Map();
  boat.rooms.forEach((room, order) => {
    rooms.set(room.key, Number(db.prepare(`INSERT INTO rooms (boat_id,name,capacity,quantity,bed_type,has_ac,
      attached_bathroom,description,features,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      boatId, room.name, room.capacity, room.quantity, room.bed, room.ac, room.bath, room.description || '',
      room.features.join('\n'), order, now, now).lastInsertRowid));
  });

  const trips = new Map();
  boat.trips.forEach((trip, order) => {
    const tripId = Number(db.prepare(`INSERT INTO trips (boat_id,name,duration_type,days,nights,boarding_point,itinerary,
      meal_plan,meals_note,activities,inclusions,exclusions,extra_charges,sort_order,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      boatId, trip.name, trip.type, trip.days, trip.nights, boat.location, trip.itinerary, trip.mealPlan,
      trip.mealsNote, trip.activities, trip.inclusions, trip.exclusions || '',
      trip.extraCharges ?? ILLUSTRATIVE_EXTRAS, order, now, now).lastInsertRowid);
    trips.set(trip.key, { id: tripId, nights: trip.nights });
    trip.destinations.forEach((destination, sequence) => {
      db.prepare('INSERT INTO trip_destinations (trip_id,destination_id,sequence) SELECT ?,id,? FROM destinations WHERE slug=?')
        .run(tripId, sequence, destination);
    });
  });

  for (const price of boat.prices) {
    db.prepare(`INSERT INTO prices (boat_id,room_id,trip_id,basis,amount,label,guests_included,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(
      boatId, price.room ? rooms.get(price.room) : null, price.trip ? trips.get(price.trip).id : null,
      price.basis, price.amount, price.label || PRICE_LABEL, price.guests ?? null, now, now);
  }

  addDepartures(db, boatId, boat, trips, now, start);
}

function addDepartures(db, boatId, boat, trips, now, start) {
  for (const plan of boat.departures) {
    const trip = trips.get(plan.trip);
    if (!trip) continue;
    for (let n = 0; n < plan.count; n++) {
      const date = addDays(start, plan.first + n * plan.every);
      db.prepare(`INSERT INTO departure_schedules (boat_id,trip_id,departure_date,return_date,departure_info,notes,created_at)
        VALUES (?,?,?,?,?,?,?)`).run(boatId, trip.id, date, addDays(date, trip.nights),
        boat.location, 'Illustrative date for demonstration.', now);
    }
  }
}

/** Demonstration dates run out after a few weeks, so a boat with none upcoming gets a new set. */
function refreshDates(db, now, start) {
  for (const boat of BOATS) {
    const row = db.prepare('SELECT id FROM boats WHERE slug=? AND is_demo=1').get(boat.slug);
    if (!row) continue;
    if (db.prepare('SELECT 1 FROM departure_schedules WHERE boat_id=? AND departure_date>=? LIMIT 1').get(row.id, start)) continue;
    const trips = new Map(boat.trips.map(trip =>
      [trip.key, db.prepare('SELECT id,nights FROM trips WHERE boat_id=? AND name=?').get(row.id, trip.name)]));
    addDepartures(db, row.id, boat, trips, now, start);
  }
}

/** Adds the demonstration listings once; afterwards only tops up their advertised dates. */
export function seedDemo(db) {
  transaction(db, () => {
    const now = Date.now();
    const start = today();
    if (db.prepare('SELECT 1 FROM boats WHERE is_demo=1 LIMIT 1').get()) return refreshDates(db, now, start);
    const operatorId = demoOperator(db, now);
    for (const boat of BOATS) addBoat(db, boat, operatorId, now, start);
  });
}
