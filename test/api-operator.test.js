import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JPEG, PNG, WEBP, addBoat, addPrice, addRoom, addSchedule, addTrip, inDays, ok, publish, startApp
} from './api-harness.test.js';

let server;
let admin;
before(async () => {
  server = await startApp();
  admin = await server.admin();
});
after(() => server.close());

const record = (operator, id) => ok(operator.get(`/api/operator/boats/${id}`));
const media = (operator, boatId, query = '', body = JPEG, type = 'image/jpeg') =>
  operator.upload(`/api/operator/boats/${boatId}/media${query}`, body, type);

test('an operator cannot read or change anything belonging to another operator', async () => {
  const [owner, intruder] = [await server.operator(), await server.operator()];
  const boat = await addBoat(owner, { name: 'Private Boat' });
  const room = await addRoom(owner, boat.id);
  const trip = await addTrip(owner, boat.id);
  const price = await addPrice(owner, boat.id, { room_id: room.id });
  const schedule = await addSchedule(owner, boat.id, { trip_id: trip.id });
  const photo = await ok(media(owner, boat.id), 201);
  const before = await record(owner, boat.id);

  const attempts = [
    ['get', `/api/operator/boats/${boat.id}`],
    ['patch', `/api/operator/boats/${boat.id}`, { name: 'Stolen' }],
    ['post', `/api/operator/boats/${boat.id}/status`, { action: 'archive' }],
    ['post', `/api/operator/boats/${boat.id}/rooms`, { name: 'Mine', capacity: 2 }],
    ['post', `/api/operator/boats/${boat.id}/trips`, { name: 'Mine', duration_type: 'day' }],
    ['post', `/api/operator/boats/${boat.id}/prices`, { amount: 1, basis: 'person' }],
    ['post', `/api/operator/boats/${boat.id}/schedules`, { departure_date: inDays(3) }],
    ['patch', `/api/operator/rooms/${room.id}`, { name: 'Stolen' }],
    ['delete', `/api/operator/rooms/${room.id}`],
    ['patch', `/api/operator/trips/${trip.id}`, { name: 'Stolen' }],
    ['delete', `/api/operator/trips/${trip.id}`],
    ['patch', `/api/operator/prices/${price.id}`, { amount: 1 }],
    ['delete', `/api/operator/prices/${price.id}`],
    ['patch', `/api/operator/schedules/${schedule.id}`, { hidden: true }],
    ['delete', `/api/operator/schedules/${schedule.id}`],
    ['patch', `/api/operator/media/${photo.id}`, { caption: 'Stolen' }],
    ['delete', `/api/operator/media/${photo.id}`],
    ['put', `/api/operator/boats/${boat.id}/media/order`, { ids: [photo.id], room_id: null }]
  ];
  for (const [method, url, body] of attempts) {
    assert.equal((await intruder[method](url, body)).status, 404, `${method} ${url}`);
  }
  assert.equal((await media(intruder, boat.id)).status, 404);
  assert.deepEqual(await record(owner, boat.id), before);

  assert.deepEqual((await ok(intruder.get('/api/operator/boats'))).items, []);
  assert.equal((await server.client().get(`/api/operator/boats/${boat.id}`)).status, 401);
  assert.equal((await admin.get('/api/operator/boats')).status, 403);
  assert.equal((await owner.get('/api/operator/boats/abc')).status, 404);
});

test('room and trip ids from another boat are rejected for prices, schedules and photos', async () => {
  const [owner, other] = [await server.operator(), await server.operator()];
  const mine = await addBoat(owner);
  const sibling = await addBoat(owner, { name: 'Second Boat' });
  const theirs = await addBoat(other);
  const price = await addPrice(owner, mine.id);
  const schedule = await addSchedule(owner, mine.id);

  for (const boat of [[owner, sibling], [other, theirs]]) {
    const room = await addRoom(boat[0], boat[1].id);
    const trip = await addTrip(boat[0], boat[1].id);
    const expect = async (promise, field) => {
      const res = await promise;
      assert.equal(res.status, 400, JSON.stringify(res.body));
      assert.ok(res.body.fields[field], field);
    };
    const prices = `/api/operator/boats/${mine.id}/prices`;
    await expect(owner.post(prices, { amount: 10, basis: 'room', room_id: room.id }), 'room_id');
    await expect(owner.post(prices, { amount: 10, basis: 'person', trip_id: trip.id }), 'trip_id');
    await expect(owner.patch(`/api/operator/prices/${price.id}`, { room_id: room.id }), 'room_id');
    await expect(owner.patch(`/api/operator/prices/${price.id}`, { trip_id: trip.id }), 'trip_id');
    await expect(owner.post(`/api/operator/boats/${mine.id}/schedules`,
      { departure_date: inDays(5), trip_id: trip.id }), 'trip_id');
    await expect(owner.patch(`/api/operator/schedules/${schedule.id}`, { trip_id: trip.id }), 'trip_id');
    await expect(media(owner, mine.id, `?room_id=${room.id}`), 'room_id');
  }
  assert.equal(server.db.prepare('SELECT count(*) n FROM media WHERE boat_id=?').get(mine.id).n, 0);
});

test('one operator manages several boats and rooms and the overview counts them', async () => {
  const operator = await server.operator();
  const first = await addBoat(operator, { name: 'Jol Kanya' });
  const second = await addBoat(operator, { name: 'Jol Kanya' });
  const bangla = await addBoat(operator, { name: 'নীল তারা' });
  assert.equal(first.slug, 'jol-kanya');
  assert.equal(second.slug, 'jol-kanya-2');
  assert.match(bangla.slug, /^boat(-\d+)?$/);
  for (const name of ['Couple', 'Family', 'Group']) await addRoom(operator, first.id, { name });
  await addRoom(operator, second.id);

  const full = await record(operator, first.id);
  assert.deepEqual(full.rooms.map(r => r.name), ['Couple', 'Family', 'Group']);
  assert.equal(full.listing_status, 'draft');
  assert.equal(full.category, '');
  const overview = await ok(operator.get('/api/operator/overview'));
  assert.deepEqual([overview.boats, overview.drafts, overview.published, overview.pending, overview.rooms], [3, 3, 0, 0, 4]);
  assert.deepEqual([overview.views_30d, overview.call_clicks_30d, overview.whatsapp_clicks_30d], [0, 0, 0]);
  assert.deepEqual(Object.keys(overview.recent[0]), ['id', 'name', 'listing_status', 'status_reason', 'updated_at']);
  assert.equal((await ok(operator.get('/api/operator/boats'))).items.length, 3);
});

test('boat, room, trip, price and schedule fields are saved, patched and validated', async () => {
  const operator = await server.operator();
  const boat = await addBoat(operator, {
    tagline: 'Slow water', category: 'premium', total_capacity: '12', decks: 2, highlights: 'Rooftop\n\n Lounge ',
    facilities: ['rooftop', 'lounge'], source_url: 'https://example.com/boat', theme: 'green', featured: true,
    listing_status: 'published'
  });
  const room = await addRoom(operator, boat.id, { features: 'Fan\nWindow', has_ac: true });
  const trip = await addTrip(operator, boat.id, {
    duration_type: 'multi', destinations: ['niladri-lake', 'tanguar-haor'], meal_plan: 'full'
  });
  await addPrice(operator, boat.id, { basis: 'night', room_id: room.id, trip_id: trip.id });
  await addPrice(operator, boat.id, { basis: 'night' });
  await addPrice(operator, boat.id, { basis: 'custom', label: 'per family of four' });
  await addSchedule(operator, boat.id, { trip_id: trip.id, departure_date: inDays(20) });

  let full = await record(operator, boat.id);
  assert.equal(full.listing_status, 'draft');
  assert.equal(full.featured, false);
  assert.equal(full.category, 'premium');
  assert.equal(full.total_capacity, 12);
  assert.equal(full.highlights, 'Rooftop\nLounge');
  assert.deepEqual(full.facilities, ['rooftop', 'lounge']);
  assert.deepEqual(full.trips[0].destinations, ['niladri-lake', 'tanguar-haor']);
  assert.deepEqual([full.trips[0].days, full.trips[0].nights], [3, 2]);
  assert.equal(full.schedules[0].return_date, inDays(22));
  assert.deepEqual(full.prices.map(p => p.unit).sort(),
    ['per family of four', 'per room per night', 'whole boat per night']);

  await ok(operator.patch(`/api/operator/boats/${boat.id}`, { tagline: 'New', category: '', facilities: [] }));
  await ok(operator.patch(`/api/operator/rooms/${room.id}`, { published: false }));
  await ok(operator.patch(`/api/operator/trips/${trip.id}`, { destinations: ['tekerghat'] }));
  full = await record(operator, boat.id);
  assert.deepEqual([full.tagline, full.category, full.decks, full.facilities], ['New', '', 2, []]);
  assert.deepEqual([full.rooms[0].published, full.rooms[0].has_ac, full.rooms[0].features], [false, true, 'Fan\nWindow']);
  assert.deepEqual(full.trips[0].destinations, ['tekerghat']);

  const bad = await operator.post('/api/operator/boats', {
    name: '', total_capacity: -1, decks: 1.5, category: 'gold', source_url: 'javascript:alert(1)',
    description: 'x'.repeat(5001), facilities: 'rooftop'
  });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.fields).sort(),
    ['decks', 'description', 'facilities', 'name', 'source_url', 'total_capacity']);
  for (const [url, body, field] of [
    ['', { name: 'Ok name', category: 'gold' }, 'category'],
    ['', { name: 'Ok name', facilities: ['jacuzzi'] }, 'facilities'],
    [`/${boat.id}/rooms`, { name: 'R', capacity: 0 }, 'capacity'],
    [`/${boat.id}/trips`, { name: 'T', duration_type: 'week' }, 'duration_type'],
    [`/${boat.id}/trips`, { name: 'T', duration_type: 'day', nights: 1 }, 'nights'],
    [`/${boat.id}/trips`, { name: 'T', duration_type: 'day', destinations: ['mars'] }, 'destinations'],
    [`/${boat.id}/prices`, { amount: 0, basis: 'person' }, 'amount'],
    [`/${boat.id}/prices`, { amount: 10.5, basis: 'person' }, 'amount'],
    [`/${boat.id}/prices`, { amount: 10, basis: 'room' }, 'room_id'],
    [`/${boat.id}/prices`, { amount: 10, basis: 'boat', room_id: room.id }, 'room_id'],
    [`/${boat.id}/prices`, { amount: 10, basis: 'custom' }, 'label'],
    [`/${boat.id}/prices`, { amount: 10, basis: 'person', valid_date: '2027-02-30' }, 'valid_date'],
    [`/${boat.id}/schedules`, { departure_date: '2020-01-01' }, 'departure_date'],
    [`/${boat.id}/schedules`, { departure_date: inDays(5), return_date: inDays(4) }, 'return_date'],
    [`/${boat.id}/schedules`, {}, 'departure_date']
  ]) {
    const res = await operator.post(`/api/operator/boats${url}`, body);
    assert.equal(res.status, 400, `${url} ${JSON.stringify(body)}`);
    assert.ok(res.body.fields[field], `${field}: ${JSON.stringify(res.body)}`);
  }
  const emptied = await operator.patch(`/api/operator/boats/${boat.id}`, { name: '  ' });
  assert.ok(emptied.body.fields.name);
});

test('the profile is read and patched, with numbers normalized', async () => {
  const operator = await server.operator();
  const profile = await ok(operator.get('/api/operator/profile'));
  assert.equal(profile.address, 'Sunamganj town');
  const saved = await ok(operator.patch('/api/operator/profile', {
    name: 'New Name', whatsapp: '01912 345678', contact_phone: '', role: 'admin'
  }));
  assert.deepEqual([saved.name, saved.whatsapp, saved.contact_phone, saved.address],
    ['New Name', '+8801912345678', '', 'Sunamganj town']);
  assert.equal((await ok(operator.get('/api/auth/me'))).user.role, 'operator');
  const bad = await operator.patch('/api/operator/profile', { contact_phone: 'call me', business_name: '' });
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['business_name', 'contact_phone']);
});

test('the listing state table is enforced for every status and action', async () => {
  const operator = await server.operator();
  const boat = await addBoat(operator);
  const statuses = ['draft', 'pending', 'published', 'rejected', 'suspended', 'archived'];
  const table = {
    operator: {
      submit: { draft: 'pending', rejected: 'pending' },
      unpublish: { published: 'draft', pending: 'draft' },
      archive: { draft: 'archived', pending: 'archived', published: 'archived', rejected: 'archived', archived: 'archived' },
      restore: { archived: 'draft' }
    },
    admin: {
      approve: { pending: 'published' },
      reject: { pending: 'rejected' },
      suspend: { published: 'suspended', pending: 'suspended', draft: 'suspended', rejected: 'suspended', archived: 'suspended' },
      reinstate: { suspended: 'draft' }
    }
  };
  for (const action of [undefined, 'approve', ['submit']]) {
    const res = await operator.post(`/api/operator/boats/${boat.id}/status`, { action });
    assert.ok(res.status === 400 && res.body.fields.action, `action ${action}`);
  }
  const set = server.db.prepare('UPDATE boats SET listing_status=?, approved_at=NULL WHERE id=?');
  const current = () => server.db.prepare('SELECT listing_status FROM boats WHERE id=?').get(boat.id).listing_status;
  for (const [actor, actions] of Object.entries(table)) {
    for (const [action, moves] of Object.entries(actions)) {
      for (const from of statuses) {
        set.run(from, boat.id);
        const res = actor === 'operator'
          ? await operator.post(`/api/operator/boats/${boat.id}/status`, { action })
          : await admin.post(`/api/admin/listings/${boat.id}/decision`, { action, reason: 'Because' });
        const label = `${actor} ${action} from ${from}`;
        assert.equal(res.status, moves[from] ? 200 : 409, label);
        assert.equal(current(), moves[from] ?? from, label);
      }
    }
  }
});

test('submitting needs the basics, and an approved listing returns directly unless reviewed again', async () => {
  const operator = await server.operator();
  const boat = await addBoat(operator, { description: '', location: '' });
  await ok(operator.patch('/api/operator/profile', { contact_phone: '', whatsapp: '' }));
  const status = action => operator.post(`/api/operator/boats/${boat.id}/status`, { action });
  const decide = (action, reason) => admin.post(`/api/admin/listings/${boat.id}/decision`, { action, reason });

  const incomplete = await status('submit');
  assert.equal(incomplete.status, 400);
  assert.deepEqual(Object.keys(incomplete.body.fields).sort(), ['contact_phone', 'description', 'location']);
  await ok(operator.patch('/api/operator/profile', { whatsapp: '01712000000' }));
  await ok(operator.patch(`/api/operator/boats/${boat.id}`, { description: 'Boat', location: 'Ghat' }));
  assert.equal((await ok(status('submit'))).listing_status, 'pending');
  assert.equal((await record(operator, boat.id)).edited_after_review, false);
  await ok(decide('approve'));
  assert.equal((await record(operator, boat.id)).edited_after_review, false);

  // Every kind of change to an approved listing flags it.
  const flagged = async change => {
    await ok(decide('mark_reviewed'));
    await change();
    assert.equal((await record(operator, boat.id)).edited_after_review, true, String(change));
  };
  let room;
  let trip;
  let price;
  let schedule;
  let photo;
  await flagged(() => ok(operator.patch(`/api/operator/boats/${boat.id}`, { tagline: 'x' })));
  await flagged(async () => { room = await addRoom(operator, boat.id); });
  await flagged(async () => { trip = await addTrip(operator, boat.id); });
  await flagged(async () => { price = await addPrice(operator, boat.id); });
  await flagged(async () => { schedule = await addSchedule(operator, boat.id); });
  await flagged(async () => { photo = await ok(media(operator, boat.id), 201); });
  await flagged(() => ok(operator.patch(`/api/operator/media/${photo.id}`, { caption: 'Deck' })));
  await flagged(() => ok(operator.put(`/api/operator/boats/${boat.id}/media/order`, { ids: [photo.id], room_id: null })));
  await flagged(() => ok(operator.delete(`/api/operator/media/${photo.id}`), 204));
  await flagged(() => ok(operator.delete(`/api/operator/schedules/${schedule.id}`), 204));
  await flagged(() => ok(operator.delete(`/api/operator/prices/${price.id}`), 204));
  await flagged(() => ok(operator.delete(`/api/operator/trips/${trip.id}`), 204));
  await flagged(() => ok(operator.delete(`/api/operator/rooms/${room.id}`), 204));

  await ok(status('unpublish'));
  assert.equal((await ok(status('submit'))).listing_status, 'published');
  await ok(status('archive'));
  await ok(status('restore'));
  assert.equal((await ok(status('submit'))).listing_status, 'published');

  await ok(decide('suspend', 'Misleading photos'));
  assert.equal((await record(operator, boat.id)).status_reason, 'Misleading photos');
  await ok(decide('reinstate'));
  assert.equal((await ok(status('submit'))).listing_status, 'pending', 'reviewed again after suspension');
  assert.equal((await decide('reject')).status, 400, 'a reason is required');
  await ok(decide('reject', 'Add rooms'));
  assert.equal((await ok(status('submit'))).listing_status, 'pending');
});

test('photo uploads check type, content and size and keep files in step with rows', async () => {
  const operator = await server.operator();
  const boat = await addBoat(operator);
  const room = await addRoom(operator, boat.id);
  const startFiles = server.files().length;
  const rows = () => server.db.prepare('SELECT count(*) n FROM media WHERE boat_id=?').get(boat.id).n;

  assert.equal((await media(operator, boat.id, '', JPEG, 'image/gif')).status, 415);
  assert.equal((await media(operator, boat.id, '', JPEG, 'image/png')).status, 415, 'content must match the type');
  assert.equal((await media(operator, boat.id, '', Buffer.from('<svg/>'), 'image/jpeg')).status, 415);
  const big = Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)]);
  assert.equal((await media(operator, boat.id, '', big)).status, 413);
  assert.equal(rows(), 0);
  assert.equal(server.files().length, startFiles);

  const put = server.app.storage.put;
  server.app.storage.put = async () => { throw new Error('disk full'); };
  const silence = console.error;
  console.error = () => {};
  try {
    assert.equal((await media(operator, boat.id)).status, 502);
  } finally {
    server.app.storage.put = put;
    console.error = silence;
  }
  assert.equal(rows(), 0);

  const first = await ok(media(operator, boat.id, '?caption=Front%20deck'), 201);
  const second = await ok(media(operator, boat.id, '', PNG, 'image/png'), 201);
  const inRoom = await ok(media(operator, boat.id, `?room_id=${room.id}`, WEBP, 'image/webp'), 201);
  assert.match(first.url, /^\/media\/[a-f0-9]{32}\.jpg$/);
  assert.match(inRoom.url, /\.webp$/);
  const served = await fetch(server.base + first.url);
  assert.equal(served.status, 200);
  assert.equal((await served.arrayBuffer()).byteLength, JPEG.length);
  assert.equal(server.files().length, startFiles + 3);

  let { photos } = await record(operator, boat.id);
  assert.deepEqual(photos.map(p => [p.id, p.room_id, p.is_cover, p.caption]), [
    [first.id, null, true, 'Front deck'], [second.id, null, false, ''], [inRoom.id, room.id, true, '']
  ]);
  await ok(operator.patch(`/api/operator/media/${second.id}`, { is_cover: true }));
  await ok(operator.put(`/api/operator/boats/${boat.id}/media/order`, { ids: [second.id, first.id], room_id: null }));
  ({ photos } = await record(operator, boat.id));
  assert.deepEqual(photos.filter(p => p.room_id === null).map(p => [p.id, p.is_cover]),
    [[second.id, true], [first.id, false]]);
  const foreign = await operator.put(`/api/operator/boats/${boat.id}/media/order`, { ids: [inRoom.id], room_id: null });
  assert.equal(foreign.status, 400);

  await ok(operator.delete(`/api/operator/media/${first.id}`), 204);
  assert.equal(server.files().length, startFiles + 2);
  await ok(operator.delete(`/api/operator/rooms/${room.id}`), 204);
  assert.equal(server.files().length, startFiles + 1);
  assert.equal(rows(), 1);
});

test('photo counts are limited for the gallery and for each room', async () => {
  const operator = await server.operator();
  const boat = await addBoat(operator);
  const room = await addRoom(operator, boat.id);
  for (let i = 0; i < 30; i++) await ok(media(operator, boat.id), 201);
  assert.equal((await media(operator, boat.id)).status, 409);
  for (let i = 0; i < 10; i++) await ok(media(operator, boat.id, `?room_id=${room.id}`), 201);
  assert.equal((await media(operator, boat.id, `?room_id=${room.id}`)).status, 409);
});

test('a published boat can be read back publicly after its owner changes it', async () => {
  const operator = await server.operator();
  const boat = await addBoat(operator, { name: 'Round Trip' });
  await publish(operator, admin, boat.id);
  await ok(operator.patch(`/api/operator/boats/${boat.id}`, { tagline: 'Updated' }));
  assert.equal((await ok(server.client().get(`/api/boats/${boat.slug}`))).tagline, 'Updated');
});
