import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { JPEG, addBoat, addPrice, addRoom, addSchedule, addTrip, inDays, ok, publish, startApp }
  from './api-harness.test.js';
import { whatsappMessage } from '../public/js/public/message.js';
import { formatDate } from '../src/views/components.js';

let demo; // demonstration listings only
let real; // listings made by operators through the API
let admin;
let operator;
let stranger;

before(async () => {
  demo = await startApp({ SEED_DEMO_DATA: 'true' });
  real = await startApp();
  admin = await real.admin();
  operator = await real.operator({ whatsapp: '01912345678' });
  stranger = await real.operator();
});
after(() => Promise.all([demo.close(), real.close()]));
beforeEach(() => real.resetLimits());

// Quoted values are blanked first, so escaped operator text cannot look like an attribute.
function assertNoInline(body, url) {
  for (const tag of body.match(/<[a-zA-Z][^>]*>/g) ?? []) {
    const bare = tag.replace(/"[^"]*"/g, '""');
    assert.doesNotMatch(bare, /\s(style|on[a-z]+)\s*=/i, `${url}: ${tag}`);
    assert.doesNotMatch(tag, /(href|src|action)="\s*javascript:/i, `${url}: ${tag}`);
  }
  assert.doesNotMatch(body, /<style[\s>]/i, url);
  for (const [tag] of body.matchAll(/<script\b[^>]*>/gi)) assert.match(tag, /\ssrc=|application\/ld\+json/, url);
  assert.equal(body.match(/<h1[\s>]/g)?.length, 1, `${url}: one h1`);
  assert.equal(body.match(/<main[\s>]/g)?.length, 1, `${url}: one main`);
}

async function page(server, url, { as, status = 200, method = 'GET' } = {}) {
  const res = await fetch(server.base + url, { method, redirect: 'manual', headers: as ? { cookie: as.cookie } : {} });
  const body = await res.text();
  assert.equal(res.status, status, `${method} ${url}`);
  if (status === 200 && method === 'GET') assertNoInline(body, url);
  return { body, location: res.headers.get('location') };
}

const inputValue = (body, name) => {
  const tag = body.match(new RegExp(`<input[^>]*\\sname="${name}"[^>]*>`))?.[0];
  return tag?.match(/\svalue="([^"]*)"/)?.[1];
};
const selectedOption = (body, name) => {
  const select = body.match(new RegExp(`<select[^>]*\\sname="${name}"[^>]*>[\\s\\S]*?</select>`))?.[0];
  return select?.match(/<option value="([^"]*)" selected>/)?.[1];
};
const isChecked = (body, value) => new RegExp(`name="facility" value="${value}" checked`).test(body);
const viewsOf = id => real.db.prepare('SELECT count(*) n FROM listing_views WHERE boat_id=?').get(id).n;
const clearViews = () => real.db.exec('DELETE FROM listing_views');

async function publishedBoat(fields, owner = operator) {
  const boat = await addBoat(owner, fields);
  await publish(owner, admin, boat.id);
  return boat;
}

test('the home page offers search and ways into the catalogue', async () => {
  const { body } = await page(demo, '/');
  assert.match(body, /<form[^>]*method="get" action="\/boats"/);
  for (const name of ['destination', 'duration', 'guests', 'date']) assert.match(body, new RegExp(`name="${name}"`));
  for (const slug of ['neel-tara', 'jolpoth', 'shonar-nouka', 'nautilus']) assert.ok(body.includes(`href="/boats/${slug}"`), slug);
  for (const link of ['destination=tanguar-haor', 'category=budget', 'basis=person&amp;price_max=3000', 'duration=day']) {
    assert.ok(body.includes(`href="/boats?${link}"`), link);
  }
  assert.match(body, /৳3,000 per person/);
  assert.match(body, /href="\/list-your-boat"/);
  assert.match(body, /Contacting an operator is not a booking/);
  assert.match(body, /<link rel="canonical" href="[^"]+\/">/);
});

test('the old showcase address goes to the Nautilus page', async () => {
  const { location } = await page(demo, '/?showcase=nautilus', { status: 301 });
  assert.equal(location, '/boats/nautilus');
});

test('the catalogue lists boats and keeps every filter in the form', async () => {
  const all = (await page(demo, '/boats')).body;
  assert.match(all, /<h2 class="pub-count mb-0">4 boats<\/h2>/);
  assert.equal(all.match(/<article class="card card--link">/g).length, 4);
  assert.doesNotMatch(all, /Applied filters/);
  for (const name of ['q', 'basis', 'price_min', 'price_max', 'guests', 'room_capacity', 'category', 'ac',
    'facility', 'duration', 'destination', 'meals', 'date', 'sort']) assert.match(all, new RegExp(`name="${name}"`), name);

  const date = inDays(6);
  const query = `q=tanguar&basis=room&price_min=1000&price_max=25000&guests=6&room_capacity=2&category=budget&ac=no` +
    `&facility=rooftop&facility=lounge&duration=overnight&destination=tanguar-haor&meals=full&date=${date}&sort=price_asc`;
  const { body } = await page(demo, `/boats?${query}`);
  assert.match(body, /<h2 class="pub-count mb-0">1 boat<\/h2>/);
  assert.match(body, /href="\/boats\/jolpoth"/);
  for (const [name, value] of Object.entries({
    q: 'tanguar', price_min: '1000', price_max: '25000', guests: '6', room_capacity: '2', date
  })) assert.equal(inputValue(body, name), value, name);
  for (const [name, value] of Object.entries({
    basis: 'room', category: 'budget', ac: 'no', duration: 'overnight', destination: 'tanguar-haor', meals: 'full',
    sort: 'price_asc'
  })) assert.equal(selectedOption(body, name), value, name);
  assert.ok(isChecked(body, 'rooftop') && isChecked(body, 'lounge') && !isChecked(body, 'wifi'));
  assert.match(body, /<strong data-pub-unit>per room<\/strong>/);
  assert.match(body, /class="filters__count">13</);
  assert.match(body, /Sorted by prices per room/);
  assert.ok(body.includes(`Departing ${formatDate(date)}`));

  // A chip removes its own filter and keeps the others.
  const chip = body.match(/href="([^"]*)"><span class="visually-hidden">Remove filter: <\/span>Category: Budget/)[1];
  assert.ok(!chip.includes('category=') && chip.includes('basis=room') && chip.includes('facility=lounge'));
  assert.match(body, /href="\/boats">Clear filters<\/a>/);
  assert.match(body, /<meta name="robots" content="noindex, nofollow">/);
});

test('hidden listings are explained, nonsense is ignored and an empty result offers a way out', async () => {
  const limited = (await page(demo, '/boats?price_max=5000')).body;
  assert.match(limited, /1 boat matches your other filters but publishes no price per person/);
  assert.match(limited, /Remove price limits/);
  assert.match(limited, /href="\/boats\/jolpoth"/);
  assert.doesNotMatch(limited, /href="\/boats\/shonar-nouka"/);

  const nonsense = (await page(demo, '/boats?category=nope&destination=zzz&facility=%3Cx%3E&basis=week&guests=-4')).body;
  assert.match(nonsense, /4 boats/);
  assert.doesNotMatch(nonsense, /Applied filters|filters__count/);

  const none = (await page(demo, '/boats?q=zzzzz')).body;
  assert.match(none, /No boats match these filters/);
  assert.match(none, /href="\/boats">Clear filters/);
  const crossed = (await page(demo, '/boats?price_min=9000&price_max=100')).body;
  assert.match(crossed, /lowest price is higher than the highest/);
});

test('pagination keeps the filters', async () => {
  const server = await startApp();
  try {
    const operatorId = server.db.prepare(`INSERT INTO operators (business_name,created_at,updated_at) VALUES ('Many',1,1)`)
      .run().lastInsertRowid;
    const insert = server.db.prepare(`INSERT INTO boats (operator_id,slug,name,location,listing_status,created_at,updated_at)
      VALUES (?,?,?,'Tahirpur','published',?,1)`);
    for (let n = 1; n <= 13; n++) insert.run(operatorId, `boat-${n}`, `Boat ${n}`, n);

    const first = (await page(server, '/boats?q=Tahirpur&sort=newest')).body;
    assert.match(first, /13 boats/);
    assert.equal(first.match(/<article class="card card--link">/g).length, 12);
    assert.ok(first.includes('href="/boats?q=Tahirpur&amp;sort=newest&amp;page=2"'));
    const second = (await page(server, '/boats?q=Tahirpur&sort=newest&page=2')).body;
    assert.equal(second.match(/<article class="card card--link">/g).length, 1);
    assert.ok(second.includes('href="/boats?q=Tahirpur&amp;sort=newest"'));
    assert.match((await page(server, '/boats?page=9')).body, /Nothing on this page/);
  } finally {
    await server.close();
  }
});

test('demonstration boats are labelled, have no contact links and record no views', async () => {
  for (const slug of ['neel-tara', 'jolpoth', 'shonar-nouka', 'nautilus']) {
    const { body } = await page(demo, `/boats/${slug}`);
    assert.match(body, /Demonstration listing/, slug);
    assert.match(body, /there is no operator to contact/, slug);
    assert.doesNotMatch(body, /href="tel:|wa\.me|class="contact-bar"|data-pub-wa/, slug);
    assert.match(body, /is not a booking, and nothing is paid on HaorBoard/, slug);
    assert.doesNotMatch(body, /verified|reserv|checkout|availab|seats left/i, slug);
    assert.match(body, /Advertised departures/, slug);
    assert.doesNotMatch(body, /\b(undefined|null|NaN)\b|\[object/, slug);
  }
  assert.equal(demo.db.prepare('SELECT count(*) n FROM listing_views').get().n, 0);

  const neel = (await page(demo, '/boats/neel-tara')).body;
  assert.match(neel, /a room for 2 guests at ৳6,500 per person = ৳13,000/);
  assert.match(neel, /<h3 class="panel__title">Per person<\/h3>/);
  const jolpoth = (await page(demo, '/boats/jolpoth')).body;
  assert.match(jolpoth, /<h3 class="panel__title">Per room<\/h3>/);
  assert.doesNotMatch(jolpoth, /Example calculation/);
  assert.match(jolpoth, /Show \d+ later dates/);
  const nautilus = (await page(demo, '/boats/nautilus')).body;
  assert.match(nautilus, /No departure dates are advertised/);
  assert.match(nautilus, /href="https:\/\/www\.bdcruise\.com\/nautilus\/"/);
});

test('a real listing has call and WhatsApp links with the prepared message', async () => {
  const boat = await publishedBoat({ name: 'Shapla', total_capacity: 10 });
  const room = await addRoom(operator, boat.id, { name: 'Twin', capacity: 2 });
  const trip = await addTrip(operator, boat.id, { name: 'One night', inclusions: 'Dinner\nBreakfast', exclusions: 'Transport' });
  await addPrice(operator, boat.id, { amount: 4000, room_id: room.id, trip_id: trip.id });
  await addPrice(operator, boat.id, { amount: 30000, basis: 'boat' });
  await addSchedule(operator, boat.id, { trip_id: trip.id, departure_date: inDays(10) });
  clearViews();

  const { body } = await page(real, `/boats/${boat.slug}`);
  const message = 'Hello, I found your boat on HaorBoard. I am interested in Shapla. We are [number] guests and are ' +
    'considering [date]. Could you share the current availability and final price?';
  const link = `href="https://wa.me/8801912345678?text=${encodeURIComponent(message)}"`;
  assert.equal(body.split(link).length - 1, 2, 'contact panel and mobile bar');
  assert.equal(body.match(/href="tel:\+8801\d{9}"/g).length, 2);
  assert.ok(body.includes(`data-contact="whatsapp" data-slug="${boat.slug}"`));
  assert.ok(body.includes(`data-contact="call" data-slug="${boat.slug}"`));
  assert.match(body, /class="contact-bar"/);
  assert.match(body, /data-pub-wa data-boat="Shapla" novalidate hidden/);
  assert.match(body, /Trip price|Prices for this trip/);
  assert.ok(body.includes(formatDate(inDays(10))));
  assert.match(body, /whole boat, per trip/);
  assert.equal(body.match(/<script type="application\/ld\+json">/g).length, 1);
  assert.doesNotMatch(body, /noindex/);
  assert.equal(viewsOf(boat.id), 1);

  // The owner, an administrator and HEAD requests are not views. Another operator is.
  clearViews();
  await page(real, `/boats/${boat.slug}`, { as: operator });
  await page(real, `/boats/${boat.slug}`, { as: admin });
  await page(real, `/boats/${boat.slug}`, { method: 'HEAD' });
  assert.equal(viewsOf(boat.id), 0);
  await page(real, `/boats/${boat.slug}`, { as: stranger });
  await page(real, `/boats/${boat.slug}`, { as: stranger });
  assert.equal(viewsOf(boat.id), 1);
});

test('the prepared message takes guests and a date', () => {
  assert.match(whatsappMessage({ boat: 'A', guests: '6', date: '12 Jan 2027' }), /We are 6 guests and are considering 12 Jan 2027\./);
  assert.match(whatsappMessage({ boat: 'A', guests: '1' }), /We are 1 guest and are considering \[date\]\./);
  assert.match(whatsappMessage({ boat: 'A', guests: '-2' }), /We are \[number\] guests/);
});

test('a missing number hides its button and no numbers are explained', async () => {
  const owner = await real.operator();
  const boat = await publishedBoat({ name: 'Padma' }, owner);
  const callOnly = (await page(real, `/boats/${boat.slug}`)).body;
  assert.match(callOnly, /href="tel:/);
  assert.doesNotMatch(callOnly, /wa\.me|data-pub-wa/);

  real.db.prepare(`UPDATE operators SET contact_phone='' WHERE user_id=?`).run(owner.userId);
  const none = (await page(real, `/boats/${boat.slug}`)).body;
  assert.match(none, /This operator has not added a contact number yet/);
  assert.doesNotMatch(none, /href="tel:|wa\.me|class="contact-bar"/);
});

test('a boat with nothing but the basics renders cleanly', async () => {
  const boat = await publishedBoat({ name: 'Bare Boat' });
  const { body } = await page(real, `/boats/${boat.slug}`);
  for (const text of ['has not added room details yet', 'No trip plans are listed yet', 'Ask the operator for the price',
    'No departure dates are advertised', 'No facilities are listed', 'has not published any policies',
    'Illustration, not a photo']) assert.ok(body.includes(text), text);
  assert.doesNotMatch(body, /\b(undefined|null|NaN)\b|\[object|class="gallery"/);
  assert.match((await page(real, '/boats?q=Bare')).body, /Ask the operator for the price/);
});

test('operator text is escaped everywhere', async () => {
  const owner = await real.operator({ business_name: '<i>Bad</i> Cruises' });
  const evil = '"><img src=x onerror=alert(1)>';
  const name = 'Evil <script>alert(1)</script>';
  const boat = await addBoat(owner, {
    name, tagline: evil, description: `</textarea>${evil}`, location: evil, bathroom_info: evil, dining_info: evil,
    highlights: evil, child_policy: evil, extra_guest_policy: evil, cancellation_policy: evil
  });
  const room = await addRoom(owner, boat.id, { name: evil, bed_type: evil, description: evil, features: evil });
  const trip = await addTrip(owner, boat.id, {
    name: evil, boarding_point: evil, itinerary: evil, meals_note: evil, activities: evil, inclusions: evil,
    exclusions: evil, extra_charges: evil
  });
  await addPrice(owner, boat.id, { amount: 500, basis: 'custom', label: '<b>unit</b>', room_id: room.id, trip_id: trip.id });
  await addSchedule(owner, boat.id, { trip_id: trip.id, departure_info: evil, notes: evil });
  await ok(owner.upload(`/api/operator/boats/${boat.id}/media?caption=${encodeURIComponent(evil)}`, JPEG, 'image/jpeg'), 201);
  await publish(owner, admin, boat.id);

  for (const [url, as] of [['/'], ['/boats'], [`/boats/${boat.slug}`], [`/operator/preview/${boat.id}`, owner],
    [`/boats?q=${encodeURIComponent(evil)}`]]) {
    const { body } = await page(real, url, { as });
    assert.doesNotMatch(body, /<script>alert|<img src=x|<i>Bad|<b>unit|<\/textarea><img/, url);
  }
  const { body } = await page(real, `/boats/${boat.slug}`);
  assert.ok(body.includes('Evil &lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(body.includes('&lt;b&gt;unit&lt;/b&gt;'));
});

test('listings that are not public are not found', async () => {
  const draft = await addBoat(operator, { name: 'Draft Boat' });
  const pending = await addBoat(operator, { name: 'Pending Boat' });
  await ok(operator.post(`/api/operator/boats/${pending.id}/status`, { action: 'submit' }));
  const suspended = await publishedBoat({ name: 'Stopped Boat' });
  await ok(admin.post(`/api/admin/listings/${suspended.id}/decision`, { action: 'suspend', reason: 'Checking' }));
  const archived = await publishedBoat({ name: 'Old Boat' });
  await ok(operator.post(`/api/operator/boats/${archived.id}/status`, { action: 'archive' }));

  const owner = await real.operator();
  const orphaned = await publishedBoat({ name: 'Suspended Owner Boat' }, owner);
  await page(real, `/boats/${orphaned.slug}`);
  await ok(admin.post(`/api/admin/users/${owner.userId}/status`, { status: 'suspended', reason: 'Checking' }));

  for (const slug of [draft.slug, pending.slug, suspended.slug, archived.slug, orphaned.slug, 'no-such-boat']) {
    const { body } = await page(real, `/boats/${slug}`, { status: 404 });
    assert.match(body, /Error 404/, slug);
  }
  assert.doesNotMatch((await page(real, '/boats')).body, /Draft Boat|Pending Boat|Stopped Boat|Old Boat|Suspended Owner Boat/);
});

test('only the owner and administrators can preview a listing', async () => {
  const boat = await addBoat(operator, { name: 'Preview Boat' });
  const url = `/operator/preview/${boat.id}`;
  clearViews();

  assert.equal((await page(real, url, { status: 302 })).location, '/login');
  await page(real, url, { as: stranger, status: 404 });
  await page(real, '/operator/preview/999999', { as: admin, status: 404 });
  await page(real, '/operator/preview/1e3', { as: admin, status: 404 });

  for (const as of [operator, admin]) {
    const { body } = await page(real, url, { as });
    assert.match(body, /Listing status: Draft\./);
    assert.match(body, /<meta name="robots" content="noindex, nofollow">/);
    assert.doesNotMatch(body, /href="tel:|wa\.me|data-contact|rel="canonical"|ld\+json/);
    assert.match(body, /<span class="btn btn--call btn--block" aria-disabled="true">Call the operator<\/span>/);
    assert.match(body, /These buttons do nothing in the preview/);
  }
  assert.equal(viewsOf(boat.id), 0);
});

test('the page styles and scripts are served', async () => {
  for (const file of ['/css/public.css', '/js/public/search.js', '/js/public/boat.js', '/js/public/message.js']) {
    assert.equal((await fetch(demo.base + file)).status, 200, file);
  }
});
