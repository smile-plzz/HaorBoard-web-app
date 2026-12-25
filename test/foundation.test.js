import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/http/app.js';
import { openDatabase } from '../src/db/index.js';
import { signRequest } from '../src/storage/s3.js';
import { html, jsonLd } from '../src/views/html.js';
import { normalizePhone, today, isDate, slugify } from '../src/util.js';

const tempDir = () => mkdtempSync(path.join(os.tmpdir(), 'haorboard-'));

test('html escapes values but keeps nested templates', () => {
  const out = String(html`<p title="${'"><script>'}">${['a<b', html`<i>${'&'}</i>`]}${false}${null}${0}</p>`);
  assert.equal(out, '<p title="&quot;&gt;&lt;script&gt;">a&lt;b<i>&amp;</i>0</p>');
  assert.ok(!String(jsonLd({ x: '</script>' })).includes('</script><'));
});

test('phone numbers, dates and slugs', () => {
  assert.equal(normalizePhone('01712-345678'), '+8801712345678');
  assert.equal(normalizePhone('+880 1712 345678'), '+8801712345678');
  assert.equal(normalizePhone('+44 20 7946 0958'), '+442079460958');
  for (const bad of ['', '12345', '01212345678', '+880123', 'call me', null]) assert.equal(normalizePhone(bad), null);
  assert.equal(today(new Date('2026-12-25T19:00:00Z')), '2026-12-26');
  assert.equal(isDate('2027-02-28'), true);
  assert.equal(isDate('2027-02-30'), false);
  assert.equal(slugify('  Neel Tara! '), 'neel-tara');
  assert.equal(slugify('নীল তারা'), '');
});

test('request signature matches the published AWS Signature V4 example', () => {
  const headers = signRequest({
    method: 'PUT',
    url: 'https://examplebucket.s3.amazonaws.com/test%24file.text',
    headers: { date: 'Fri, 24 May 2013 00:00:00 GMT', 'x-amz-storage-class': 'REDUCED_REDUNDANCY' },
    body: 'Welcome to Amazon S3.',
    region: 'us-east-1',
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    date: new Date('2013-05-24T00:00:00Z')
  });
  assert.match(headers.authorization, /Signature=98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd$/);
});

test('partial storage settings and a missing production secret are refused', () => {
  assert.throws(() => loadConfig({ S3_BUCKET: 'x' }), /Incomplete object storage/);
  assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /SESSION_SECRET/);
  assert.equal(loadConfig({ NODE_ENV: 'production', SESSION_SECRET: 's' }).seedDemo, false);
});

// The exact tables the booking prototype created, including its later added columns.
const LEGACY_SCHEMA = `
CREATE TABLE boats (id INTEGER PRIMARY KEY, name TEXT NOT NULL, tagline TEXT NOT NULL, description TEXT NOT NULL,
  departure_point TEXT NOT NULL, duration TEXT NOT NULL, highlights TEXT NOT NULL, theme TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '', itinerary TEXT NOT NULL DEFAULT '', inclusions TEXT NOT NULL DEFAULT '',
  exclusions TEXT NOT NULL DEFAULT '', showcase INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 1);
CREATE TABLE rooms (id INTEGER PRIMARY KEY, boat_id INTEGER NOT NULL REFERENCES boats(id), name TEXT NOT NULL,
  capacity INTEGER NOT NULL, price_per_person INTEGER NOT NULL, features TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 1);
CREATE TABLE departures (id INTEGER PRIMARY KEY, boat_id INTEGER NOT NULL REFERENCES boats(id),
  departure_date TEXT NOT NULL, return_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open');
CREATE TABLE departure_prices (departure_id INTEGER NOT NULL REFERENCES departures(id),
  room_id INTEGER NOT NULL REFERENCES rooms(id), price_per_person INTEGER NOT NULL, PRIMARY KEY(departure_id,room_id));
CREATE TABLE bookings (id TEXT PRIMARY KEY, departure_id INTEGER NOT NULL REFERENCES departures(id),
  room_id INTEGER NOT NULL REFERENCES rooms(id), guest_name TEXT NOT NULL);
INSERT INTO boats VALUES (7,'Real Boat','Tag','Owner written','Tahirpur Ghat','3 days · 2 nights','Rooftop|All meals','green',
  '','Tanguar Haor and Niladri Lake','All meals','Transport',0,1);
INSERT INTO rooms VALUES (11,7,'Family',4,9000,'AC|Attached washroom',1);
INSERT INTO departures VALUES (21,7,'2099-01-10','2099-01-12','open');
INSERT INTO departure_prices VALUES (21,11,12000);
INSERT INTO bookings VALUES ('HB-1',21,11,'Guest');
`;

test('booking prototype data is carried over and old booking rows are preserved', () => {
  const dir = tempDir();
  const old = new DatabaseSync(path.join(dir, 'haorboard.sqlite'));
  old.exec(LEGACY_SCHEMA);
  old.close();
  const db = openDatabase({ dataDir: dir, isProduction: false });
  try {
    const boat = db.prepare('SELECT * FROM boats WHERE id=7').get();
    assert.equal(boat.slug, 'real-boat');
    assert.equal(boat.listing_status, 'draft');
    const room = db.prepare('SELECT * FROM rooms WHERE id=11').get();
    assert.deepEqual([room.capacity, room.has_ac, room.attached_bathroom], [4, 1, 1]);
    const prices = db.prepare('SELECT amount,basis,valid_date FROM prices WHERE room_id=11 ORDER BY amount').all();
    assert.deepEqual(prices.map(p => ({ ...p })), [
      { amount: 9000, basis: 'person', valid_date: null },
      { amount: 12000, basis: 'person', valid_date: '2099-01-10' }
    ]);
    const trip = db.prepare('SELECT * FROM trips WHERE boat_id=7').get();
    assert.deepEqual([trip.days, trip.nights, trip.duration_type, trip.meal_plan], [3, 2, 'multi', 'full']);
    assert.equal(db.prepare('SELECT count(*) n FROM trip_destinations WHERE trip_id=?').get(trip.id).n, 2);
    assert.equal(db.prepare('SELECT count(*) n FROM departure_schedules WHERE boat_id=7').get().n, 1);
    assert.equal(db.prepare('SELECT count(*) n FROM legacy_bookings').get().n, 1);
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
    assert.ok(readdirSync(dir).some(f => f.startsWith('backup-before-discovery-')));
  } finally {
    db.close();
  }
  openDatabase({ dataDir: dir, isProduction: false }).close(); // second start must be a no-op
  rmSync(dir, { recursive: true, force: true });
});

test('server starts, answers health and rejects booking routes and cross-origin writes', async () => {
  const dir = tempDir();
  const app = createApp(loadConfig({ DATA_DIR: dir, SEED_DEMO_DATA: 'false', ADMIN_PHONE: '01700000000', ADMIN_PASSWORD: 'admin-pass-123' }));
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    assert.equal((await fetch(base + '/api/health')).status, 200);
    for (const route of ['/api/holds', '/api/checkout', '/api/offers', '/api/bookings/HB-1', '/api/owner/overview']) {
      assert.equal((await fetch(base + route, { method: 'POST' })).status, 404, route);
    }
    const cross = await fetch(base + '/api/auth/login', { method: 'POST', headers: { origin: 'https://evil.example' } });
    assert.equal(cross.status, 403);
    assert.equal(app.db.prepare("SELECT count(*) n FROM users WHERE role='admin'").get().n, 1);
    for (const escape of ['/css/..%2f..%2fserver.js', '/js/%2e%2e/%2e%2e/package.json']) {
      assert.equal((await fetch(base + escape)).status, 404, escape);
    }
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
