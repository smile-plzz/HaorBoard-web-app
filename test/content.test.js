import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../src/db/index.js';
import { seedDemo } from '../src/db/seed.js';
import { boatMeta, catalogMeta, excerpt, homeMeta } from '../src/views/seo.js';
import {
  howItWorksPage, aboutPage, privacyPage, listYourBoatPage, sitemapXml, robotsTxt
} from '../src/views/pages/info.js';
import { today } from '../src/util.js';

const BASE = 'https://haorboard.example';
const FORBIDDEN = /verified|guarantee|availab|reserv|checkout/i;
const hasCatalog = existsSync(new URL('../src/domain/catalog.js', import.meta.url));

function withDatabase(run) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'haorboard-content-'));
  const db = openDatabase({ dataDir: dir, isProduction: false });
  const finish = () => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  };
  return Promise.resolve().then(() => run(db)).finally(finish);
}

const count = (db, table) => db.prepare(`SELECT count(*) n FROM ${table}`).get().n;
const TABLES = ['operators', 'boats', 'boat_facilities', 'rooms', 'trips', 'trip_destinations', 'prices',
  'departure_schedules'];
const snapshot = db => Object.fromEntries(TABLES.map(table => [table, count(db, table)]));

function insertRealBoat(db, slug, name) {
  const now = Date.now();
  const user = db.prepare(`INSERT INTO users (name,phone,password_hash,role,created_at,updated_at)
    VALUES ('Owner','+8801712345678','x','operator',?,?)`).run(now, now).lastInsertRowid;
  const operator = db.prepare(`INSERT INTO operators (user_id,business_name,created_at,updated_at)
    VALUES (?,'Real operator',?,?)`).run(user, now, now).lastInsertRowid;
  db.prepare(`INSERT INTO boats (operator_id,slug,name,listing_status,created_at,updated_at)
    VALUES (?,?,?,'published',?,?)`).run(operator, slug, name, now, now);
}

test('demonstration data is complete, contactless and seeded only once', () => withDatabase(db => {
  seedDemo(db);
  const first = snapshot(db);
  seedDemo(db);
  assert.deepEqual(snapshot(db), first);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);

  const boats = db.prepare('SELECT * FROM boats ORDER BY id').all();
  assert.deepEqual(boats.map(b => b.slug), ['neel-tara', 'jolpoth', 'shonar-nouka', 'nautilus']);
  assert.ok(boats.every(b => b.is_demo === 1 && b.listing_status === 'published' && b.category_id !== undefined));
  assert.equal(new Set(boats.map(b => b.category_id).filter(Boolean)).size, 3);

  const operators = db.prepare('SELECT * FROM operators').all();
  assert.equal(operators.length, 1);
  assert.deepEqual([operators[0].business_name, operators[0].user_id, operators[0].contact_phone,
    operators[0].whatsapp, operators[0].is_demo], ['HaorBoard demonstration', null, '', '', 1]);

  const nautilus = boats.find(b => b.slug === 'nautilus');
  assert.equal(nautilus.source_url, 'https://www.bdcruise.com/nautilus/');
  assert.match(nautilus.description, /independent demonstration/i);
  assert.match(nautilus.description, /has not approved/i);
  assert.match(nautilus.description, /rooms and rates shown here are illustrative/i);
  assert.equal(db.prepare('SELECT count(*) n FROM departure_schedules WHERE boat_id=?').get(nautilus.id).n, 0);

  for (const boat of boats) {
    for (const table of ['rooms', 'trips', 'prices', 'boat_facilities']) {
      assert.ok(db.prepare(`SELECT count(*) n FROM ${table} WHERE boat_id=?`).get(boat.id).n > 0, `${boat.slug} ${table}`);
    }
  }
  assert.equal(count(db, 'boat_facilities'), 7 + 9 + 11 + 4); // every facility slug exists
  assert.equal(count(db, 'trip_destinations'), 3 + 1 + 4 + 3 + 5 + 5);
  assert.deepEqual(db.prepare('SELECT DISTINCT basis FROM prices ORDER BY basis').all().map(p => p.basis),
    ['boat', 'person', 'room']);
  assert.ok(db.prepare('SELECT label FROM prices').all().every(p => /illustrative/i.test(p.label)));
  const dates = db.prepare('SELECT departure_date, return_date FROM departure_schedules').all();
  assert.ok(dates.length > 0);
  assert.ok(dates.every(d => d.departure_date > today() && d.return_date >= d.departure_date));
  assert.doesNotMatch(JSON.stringify([boats, db.prepare('SELECT * FROM trips').all()]), FORBIDDEN);
}));

test('seeding never imitates a real listing and stops when demonstration boats exist', async () => {
  await withDatabase(db => {
    insertRealBoat(db, 'nautilus', 'Nautilus');
    seedDemo(db);
    assert.equal(db.prepare("SELECT count(*) n FROM boats WHERE name='Nautilus'").get().n, 1);
    assert.equal(db.prepare('SELECT count(*) n FROM boats WHERE is_demo=1').get().n, 3);
  });
  await withDatabase(db => {
    insertRealBoat(db, 'sample', 'Sample');
    db.exec('UPDATE boats SET is_demo=1');
    const before = snapshot(db);
    seedDemo(db);
    assert.deepEqual(snapshot(db), before);
  });
});

test('home and catalogue metadata', () => {
  assert.equal(homeMeta(BASE + '/').canonical, `${BASE}/`);
  assert.equal(homeMeta(BASE).jsonLd['@type'], 'WebSite');
  for (const plain of [{}, { basis: 'person', sort: 'recommended', page: 1, facility: [], q: '', ac: null }]) {
    const meta = catalogMeta(BASE, plain);
    assert.equal(meta.noindex, undefined);
    assert.equal(meta.canonical, `${BASE}/boats`);
  }
  for (const filtered of [{ q: 'haor' }, { page: 2 }, { facility: ['wifi'] }, { basis: 'boat' }, { price_max: 9000 }]) {
    const meta = catalogMeta(BASE, filtered);
    assert.equal(meta.noindex, true, JSON.stringify(filtered));
    assert.equal(meta.canonical, `${BASE}/boats`);
  }
  assert.match(catalogMeta(BASE, { page: 3 }).title, /page 3/);
});

test('boat metadata indexes only real published listings and claims no offers or ratings', () => {
  const boat = {
    slug: 'real-boat', name: 'Real Boat', tagline: 'Quiet trips', description: 'Words '.repeat(80),
    location: 'Tahirpur Ghat', listing_status: 'published', is_demo: false,
    facilities: [{ slug: 'rooftop', name: 'Rooftop deck' }],
    photos: [{ url: '/media/a.jpg', is_cover: false }, { url: '/media/b.jpg', is_cover: true }]
  };
  const meta = boatMeta(boat, BASE);
  assert.equal(meta.canonical, `${BASE}/boats/real-boat`);
  assert.equal(meta.ogImage, `${BASE}/media/b.jpg`);
  assert.equal(meta.noindex, undefined);
  assert.ok(meta.description.length <= 160);
  assert.deepEqual(meta.jsonLd.map(item => item['@type']), ['Accommodation', 'BreadcrumbList']);
  assert.doesNotMatch(JSON.stringify(meta.jsonLd), /offer|rating|review|availab|price|telephone|reserv/i);

  const remote = boatMeta({ ...boat, photos: [{ url: 'https://cdn.example/c.webp' }] }, BASE);
  assert.equal(remote.ogImage, 'https://cdn.example/c.webp');
  assert.equal(boatMeta({ ...boat, photos: [] }, BASE).ogImage, undefined);

  for (const hidden of [{ is_demo: true }, { listing_status: 'pending' }, { listing_status: 'draft' }]) {
    const other = boatMeta({ ...boat, ...hidden }, BASE);
    assert.equal(other.noindex, true);
    assert.equal(other.jsonLd, undefined);
  }
  assert.match(boatMeta({ ...boat, is_demo: true }, BASE).description, /^Demonstration listing\./);
  assert.equal(excerpt('one two', 160), 'one two');
});

test('sitemap leaves out demonstration listings and robots protects private areas', () => {
  const xml = sitemapXml(`${BASE}/`, [
    { slug: 'real-boat', updated_at: Date.UTC(2027, 0, 5), is_demo: 0 },
    { slug: 'demo-boat', updated_at: Date.now(), is_demo: 1 }
  ]);
  assert.match(xml, /<loc>https:\/\/haorboard\.example\/boats\/real-boat<\/loc><lastmod>2027-01-05<\/lastmod>/);
  assert.doesNotMatch(xml, /demo-boat/);
  for (const route of ['/', '/boats', '/how-it-works', '/about', '/privacy', '/list-your-boat']) {
    assert.ok(xml.includes(`<loc>${BASE}${route}</loc>`), route);
  }
  assert.doesNotMatch(sitemapXml('http://a"><x', []), /"><x/);
  const robots = robotsTxt(BASE);
  for (const rule of ['/operator', '/admin', '/api/', '/login']) assert.ok(robots.includes(`Disallow: ${rule}\n`));
  assert.ok(robots.includes(`Sitemap: ${BASE}/sitemap.xml`));
});

test('information pages render honest copy without inline styles or scripts', () => {
  for (const view of [howItWorksPage, aboutPage, privacyPage, listYourBoatPage]) {
    const document = String(view({ baseUrl: BASE, user: null }));
    const content = /<div class="page">[\s\S]*?<\/article><\/div>/.exec(document)?.[0];
    assert.ok(content, view.name);
    assert.match(content, /<h1>/);
    assert.doesNotMatch(content, FORBIDDEN, view.name);
    assert.doesNotMatch(content, /style=|<style|<script| on[a-z]+=/i, view.name);
  }
  assert.match(String(listYourBoatPage({ baseUrl: BASE })), /href="\/register"/);
});

test('content routes respond and /owner redirects', { skip: !hasCatalog && 'src/domain/catalog.js not written yet' },
  () => withDatabase(async db => {
    const { register } = await import('../src/routes/pages-info.js');
    const routes = new Map();
    register({ get: (route, handler) => routes.set(route, handler) });
    seedDemo(db);
    insertRealBoat(db, 'real-boat', 'Real Boat');

    const call = route => {
      let result;
      routes.get(route)({
        db, baseUrl: BASE, user: null,
        html: (status, markup) => { result = { status, body: String(markup) }; },
        text: (status, body, type) => { result = { status, body, type }; },
        redirect: (location, status) => { result = { status, location }; }
      });
      return result;
    };
    for (const route of ['/how-it-works', '/about', '/privacy', '/list-your-boat', '/robots.txt']) {
      assert.equal(call(route).status, 200, route);
    }
    const sitemap = call('/sitemap.xml');
    assert.match(sitemap.type, /xml/);
    assert.match(sitemap.body, /\/boats\/real-boat</);
    assert.doesNotMatch(sitemap.body, /neel-tara|nautilus/);
    assert.deepEqual([call('/owner').status, call('/owner').location], [301, '/operator']);
  }));
