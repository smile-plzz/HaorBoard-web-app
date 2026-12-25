import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JPEG, addBoat, addPrice, addRoom, addSchedule, addTrip, inDays, ok, publish, startApp
} from './api-harness.test.js';
import { featuredBoats, getPreviewBoat, parseFilters, publicListingSlugs, searchBoats } from '../src/domain/catalog.js';
import { recordView } from '../src/domain/analytics.js';
import { ownerOfBoat } from '../src/domain/boats.js';

let server;
let admin;
let operator;
const boats = {};

const search = query => ok(server.client().get(`/api/boats?${query}`));
const names = async query => (await search(query)).items.map(item => item.name).sort();
const detail = slug => ok(server.client().get(`/api/boats/${slug}`));

before(async () => {
  server = await startApp();
  admin = await server.admin();
  operator = await server.operator({ whatsapp: '01912345678' });
  const make = async (name, fields = {}) => {
    boats[name] = await addBoat(operator, { name, ...fields });
    return boats[name].id;
  };

  // Alpha: per-person prices, a day trip and an overnight trip with different destinations and meals.
  const alpha = await make('Alpha', { category: 'premium', total_capacity: 20, facilities: ['rooftop', 'wifi'] });
  const cabin = await addRoom(operator, alpha, { name: 'AC cabin', capacity: 2, quantity: 3, has_ac: true });
  const dayTrip = await addTrip(operator, alpha, {
    name: 'Day', duration_type: 'day', meal_plan: 'partial', destinations: ['tanguar-haor']
  });
  const night = await addTrip(operator, alpha, {
    name: 'Night', duration_type: 'overnight', meal_plan: 'full', destinations: ['niladri-lake']
  });
  await addPrice(operator, alpha, { amount: 1500, trip_id: dayTrip.id });
  await addPrice(operator, alpha, { amount: 6000, trip_id: night.id, room_id: cabin.id });
  await addPrice(operator, alpha, { amount: 9000, trip_id: night.id, room_id: cabin.id, valid_date: inDays(30) });
  await addSchedule(operator, alpha, { trip_id: dayTrip.id, departure_date: inDays(10) });
  await addSchedule(operator, alpha, { trip_id: night.id, departure_date: inDays(30) });
  server.db.prepare(`INSERT INTO departure_schedules (boat_id,departure_date,return_date,created_at)
    VALUES (?,'2020-01-01','2020-01-02',0)`).run(alpha);

  // Bravo: whole-boat price only, group room, undated trip-less schedule.
  const bravo = await make('Bravo', { facilities: ['rooftop'] });
  await addRoom(operator, bravo, { name: 'Group', capacity: 8, quantity: 2 });
  await addTrip(operator, bravo, {
    name: 'Long', duration_type: 'multi', meal_plan: 'none', destinations: ['tanguar-haor', 'barek-tila']
  });
  await addPrice(operator, bravo, { amount: 40000, basis: 'boat' });
  await addSchedule(operator, bravo, { departure_date: inDays(10) });

  // Charlie: nothing but the basics.
  await make('Charlie');

  // Delta: per-person price, cheaper than Alpha's overnight.
  const delta = await make('Delta', { total_capacity: 6 });
  await addPrice(operator, delta, { amount: 3000 });

  for (const boat of Object.values(boats)) await publish(operator, admin, boat.id);
});
after(() => server.close());
beforeEach(() => server.resetLimits());

test('a boat with no rooms and no photographs is listed and shown', async () => {
  const card = (await search('q=Charlie')).items[0];
  assert.deepEqual(Object.keys(card), ['id', 'slug', 'name', 'tagline', 'location', 'category', 'total_capacity',
    'room_count', 'max_room_capacity', 'has_ac', 'is_demo', 'featured', 'theme', 'cover', 'operator_name', 'price',
    'other_price', 'duration', 'next_date']);
  assert.deepEqual([card.room_count, card.max_room_capacity, card.has_ac, card.cover, card.price, card.duration,
    card.next_date, card.category], [0, null, false, null, null, null, null, null]);
  const boat = await detail(boats.Charlie.slug);
  assert.deepEqual([boat.rooms, boat.trips, boat.prices, boat.photos, boat.schedules, boat.facilities],
    [[], [], [], [], [], []]);
});

test('detail shows contact numbers, public items only and upcoming dates', async () => {
  const boat = await detail(boats.Alpha.slug);
  assert.deepEqual(boat.contact, { phone: boat.contact.phone, whatsapp: '8801912345678' });
  assert.match(boat.contact.phone, /^\+8801/);
  assert.equal(boat.operator.business_name.startsWith('Haor Cruises'), true);
  assert.deepEqual(boat.category, { slug: 'premium', name: 'Premium' });
  assert.deepEqual(boat.schedules.map(s => s.departure_date), [inDays(10), inDays(30)]);
  assert.equal(boat.rooms[0].prices.length, 2, 'a price with a room and a trip appears under the room');
  assert.deepEqual(boat.trips.map(t => t.prices.map(p => p.amount)), [[1500], []]);
  assert.deepEqual(boat.prices, []);
  assert.deepEqual(boat.trips[0].destinations, [{ slug: 'tanguar-haor', name: 'Tanguar Haor' }]);
  assert.ok(!('status_reason' in boat) && !('operator_id' in boat));

  const trip = await addTrip(operator, boats.Charlie.id, { published: false });
  const room = await addRoom(operator, boats.Charlie.id, { published: false });
  await addPrice(operator, boats.Charlie.id, { amount: 100, trip_id: trip.id });
  await addPrice(operator, boats.Charlie.id, { amount: 100, room_id: room.id });
  await addSchedule(operator, boats.Charlie.id, { trip_id: trip.id });
  await addSchedule(operator, boats.Charlie.id, { hidden: true });
  const hidden = await detail(boats.Charlie.slug);
  assert.deepEqual([hidden.rooms, hidden.trips, hidden.prices, hidden.schedules], [[], [], [], []]);
  assert.equal((await search('q=Charlie')).items[0].price, null);
  await ok(operator.delete(`/api/operator/trips/${trip.id}`), 204);
  await ok(operator.delete(`/api/operator/rooms/${room.id}`), 204);
  const preview = getPreviewBoat(server.app, boats.Charlie.id);
  assert.equal(preview.name, 'Charlie');
});

test('missing WhatsApp gives null', async () => {
  const other = await server.operator();
  const boat = await addBoat(other, { name: 'Zulu Phone Only' });
  await publish(other, admin, boat.id);
  assert.equal((await detail(boat.slug)).contact.whatsapp, null);
  await ok(other.post(`/api/operator/boats/${boat.id}/status`, { action: 'unpublish' }));
});

test('price filtering and sorting use one basis and never mix bases', async () => {
  const all = await search('sort=price_asc');
  assert.equal(all.basis, 'person');
  assert.deepEqual(all.items.map(i => i.name).slice(0, 2), ['Alpha', 'Delta']);
  assert.deepEqual(all.items.map(i => i.price?.amount ?? null), [1500, 3000, null, null]);
  const bravo = all.items.find(i => i.name === 'Bravo');
  assert.deepEqual([bravo.price, bravo.other_price.amount, bravo.other_price.unit],
    [null, 40000, 'whole boat, per trip']);
  assert.equal(all.items[0].other_price, null);
  assert.deepEqual((await search('sort=price_desc')).items.map(i => i.price?.amount ?? null), [3000, 1500, null, null]);

  // Bravo's 40000 whole-boat price must not satisfy a per-person range, in either direction.
  const range = await search('price_min=2000&price_max=50000');
  assert.deepEqual(range.items.map(i => i.name), ['Delta']);
  assert.equal(range.excluded_by_basis, 2);
  const boat = await search('basis=boat&price_max=50000');
  assert.deepEqual([boat.items.map(i => i.name), boat.basis, boat.excluded_by_basis], [['Bravo'], 'boat', 3]);
  assert.equal((await search('basis=boat&price_max=100')).total, 0);
  assert.equal((await search('basis=boat')).excluded_by_basis, 0);
});

test('a dated price replaces the undated one on its date only', async () => {
  const price = async query => (await search(`q=Alpha&${query}`)).items[0]?.price;
  assert.equal((await price('destination=niladri-lake')).amount, 6000);
  const dated = await price(`destination=niladri-lake&date=${inDays(30)}`);
  assert.deepEqual([dated.amount, dated.valid_date], [9000, inDays(30)]);
  assert.equal((await price(`date=${inDays(10)}`)).amount, 1500);
  assert.equal((await search(`q=Alpha&date=${inDays(30)}&price_max=8000`)).total, 0);
});

test('duration, destination, meals and date must be met by the same trip', async () => {
  assert.deepEqual(await names('duration=day'), ['Alpha']);
  assert.deepEqual(await names('destination=tanguar-haor'), ['Alpha', 'Bravo']);
  assert.deepEqual(await names('destination=tanguar-haor&duration=day&meals=partial'), ['Alpha']);
  assert.deepEqual(await names('destination=niladri-lake&duration=day'), []);
  assert.deepEqual(await names('destination=tanguar-haor&meals=full'), []);
  assert.deepEqual(await names('meals=any'), ['Alpha']);
  // A schedule without a trip (Bravo) matches any trip.
  assert.deepEqual(await names(`date=${inDays(10)}`), ['Alpha', 'Bravo']);
  assert.deepEqual(await names(`date=${inDays(10)}&duration=multi`), ['Bravo']);
  assert.deepEqual(await names(`date=${inDays(10)}&duration=overnight`), []);
  assert.deepEqual(await names(`date=${inDays(30)}&duration=overnight`), ['Alpha']);
  assert.deepEqual(await names('date=2020-01-01'), []);

  const card = (await search('destination=niladri-lake')).items[0];
  assert.deepEqual(card.duration, { days: 2, nights: 1, type: 'overnight' });
  assert.equal(card.price.amount, 6000, 'the day trip price does not apply to the overnight trip');
  assert.equal(card.next_date, inDays(10));
});

test('other filters combine with AND and invalid values are ignored', async () => {
  assert.deepEqual(await names('facility=rooftop'), ['Alpha', 'Bravo']);
  assert.deepEqual(await names('facility=rooftop&facility=wifi'), ['Alpha']);
  assert.deepEqual(await names('ac=yes'), ['Alpha']);
  assert.deepEqual(await names('ac=no'), ['Bravo', 'Charlie', 'Delta']);
  assert.deepEqual(await names('category=premium'), ['Alpha']);
  assert.deepEqual(await names('guests=17'), ['Alpha']);
  assert.deepEqual(await names('guests=16'), ['Alpha', 'Bravo'], 'rooms give the capacity when unset');
  assert.deepEqual(await names('room_capacity=8'), ['Bravo']);
  assert.deepEqual(await names('q=niladri'), ['Alpha']);
  assert.deepEqual(await names('q=%25'), []);
  assert.deepEqual(await names('facility=rooftop&guests=16&destination=tanguar-haor&ac=no'), ['Bravo']);
  assert.equal((await search('sort=capacity')).items[0].name, 'Alpha');
  const junk = await search('basis=hour&price_min=abc&guests=-2&category=nope&destination=mars&facility=jacuzzi'
    + '&ac=maybe&duration=week&meals=x&date=2027-13-01&sort=random&page=zero&price_max=1e9');
  assert.deepEqual([junk.total, junk.page, junk.basis], [4, 1, 'person']);
});

test('filters survive a round trip and results are paged by twelve', async () => {
  const filters = parseFilters(new URLSearchParams('q= two  words &facility=wifi&facility=rooftop&guests=4&page=2'));
  assert.deepEqual([filters.q, filters.facility, filters.guests, filters.page, filters.date],
    ['two words', ['wifi', 'rooftop'], 4, 2, '']);
  assert.deepEqual(parseFilters(new URLSearchParams(filters)), filters);
  const empty = parseFilters(new URLSearchParams());
  assert.deepEqual(parseFilters(new URLSearchParams(empty)), empty);

  assert.equal(searchBoats(server.app, {}).total, 4);
  const operatorId = server.db.prepare('SELECT operator_id FROM boats WHERE id=?').get(boats.Alpha.id).operator_id;
  const insert = server.db.prepare(`INSERT INTO boats (operator_id,slug,name,listing_status,created_at,updated_at)
    VALUES (?,?,?,'published',1,1)`);
  for (let i = 0; i < 20; i++) insert.run(operatorId, `filler-${i}`, `Filler ${i}`);
  try {
    const first = await search('');
    const second = await search('page=2');
    assert.deepEqual([first.total, first.pages, first.items.length, second.items.length], [24, 2, 12, 12]);
    assert.equal(new Set([...first.items, ...second.items].map(i => i.id)).size, 24);
    assert.deepEqual((await search('page=9')).items, []);
  } finally {
    server.db.prepare(`DELETE FROM boats WHERE slug LIKE 'filler-%'`).run();
  }
});

test('featured order, sitemap slugs, meta and boat ownership', async () => {
  await ok(admin.post(`/api/admin/listings/${boats.Bravo.id}/decision`, { action: 'feature' }));
  assert.equal(featuredBoats(server.app, 1)[0].name, 'Bravo');
  assert.equal((await search('')).items[0].name, 'Bravo');
  assert.equal((await search('sort=newest')).items[0].name, 'Delta');
  await ok(admin.post(`/api/admin/listings/${boats.Bravo.id}/decision`, { action: 'unfeature' }));

  const slugs = publicListingSlugs(server.db);
  assert.equal(slugs.length, 4);
  assert.deepEqual(Object.keys(slugs[0]), ['slug', 'updated_at', 'is_demo']);
  const meta = await ok(server.client().get('/api/meta'));
  assert.deepEqual(Object.keys(meta), ['categories', 'facilities', 'destinations', 'bases', 'meal_plans', 'duration_types']);
  assert.deepEqual(meta.bases, ['person', 'room', 'boat', 'night', 'package', 'custom']);
  assert.equal(ownerOfBoat(server.db, boats.Alpha.id), operator.userId);
  assert.equal(ownerOfBoat(server.db, 999999), null);
});

test('the card cover comes from the gallery, then from a published room', async () => {
  const room = await addRoom(operator, boats.Delta.id);
  const inRoom = await ok(operator.upload(`/api/operator/boats/${boats.Delta.id}/media?room_id=${room.id}`,
    JPEG, 'image/jpeg'), 201);
  assert.equal((await search('q=Delta')).items[0].cover, inRoom.url);
  await ok(operator.patch(`/api/operator/rooms/${room.id}`, { published: false }));
  assert.equal((await search('q=Delta')).items[0].cover, null);
  const gallery = await ok(operator.upload(`/api/operator/boats/${boats.Delta.id}/media`, JPEG, 'image/jpeg'), 201);
  assert.equal((await search('q=Delta')).items[0].cover, gallery.url);
  assert.deepEqual((await detail(boats.Delta.slug)).photos, [{ id: gallery.id, url: gallery.url, caption: '', is_cover: true }]);
});

test('only public listings are visible, including after the operator is suspended', async () => {
  const other = await server.operator();
  const boat = await addBoat(other, { name: 'Echo' });
  const url = `/api/boats/${boat.slug}`;
  const visible = async () => (await server.client().get(url)).status;
  assert.equal(await visible(), 404, 'draft');
  await ok(other.post(`/api/operator/boats/${boat.id}/status`, { action: 'submit' }));
  assert.equal(await visible(), 404, 'pending');
  await ok(admin.post(`/api/admin/listings/${boat.id}/decision`, { action: 'approve' }));
  assert.equal(await visible(), 200);

  await ok(admin.post(`/api/admin/users/${other.userId}/status`, { status: 'suspended' }));
  assert.equal(await visible(), 404, 'suspended operator');
  assert.equal((await search('q=Echo')).total, 0);
  assert.ok(!publicListingSlugs(server.db).some(s => s.slug === boat.slug));
  assert.equal((await server.client().post(`${url}/contact`, { type: 'call' })).status, 404);
  await ok(admin.post(`/api/admin/users/${other.userId}/status`, { status: 'active' }));
  assert.equal(await visible(), 200);

  server.resetLimits();
  await ok(other.post('/api/auth/login', { phone: other.phone, password: 'operator-pass-1' }));
  await ok(other.post(`/api/operator/boats/${boat.id}/status`, { action: 'unpublish' }));
  assert.equal(await visible(), 404, 'unpublished');
  assert.equal((await server.client().get('/api/boats/no-such-boat')).status, 404);
});

test('demonstration listings never show contact numbers', async () => {
  server.db.prepare('UPDATE boats SET is_demo=1 WHERE id=?').run(boats.Delta.id);
  assert.deepEqual((await detail(boats.Delta.slug)).contact, { phone: null, whatsapp: null });
  server.db.prepare('UPDATE boats SET is_demo=0 WHERE id=?').run(boats.Delta.id);
});

test('contact taps and views are counted, and taps are rate limited', async () => {
  const c = server.client();
  const url = `/api/boats/${boats.Alpha.slug}/contact`;
  assert.equal((await c.post(url, { type: 'email' })).status, 400);
  assert.equal((await c.post('/api/boats/nope/contact', { type: 'call' })).status, 404);
  await ok(c.post(url, { type: 'whatsapp' }), 204);
  for (let i = 0; i < 9; i++) await ok(c.post(url, { type: 'call' }), 204);
  assert.equal((await c.post(url, { type: 'call' })).status, 429);

  recordView(server.db, boats.Alpha.id, 'visitor-a');
  recordView(server.db, boats.Alpha.id, 'visitor-a');
  recordView(server.db, boats.Alpha.id, 'visitor-b');
  const overview = await ok(operator.get('/api/operator/overview'));
  assert.deepEqual([overview.views_30d, overview.call_clicks_30d, overview.whatsapp_clicks_30d], [2, 9, 1]);
});
