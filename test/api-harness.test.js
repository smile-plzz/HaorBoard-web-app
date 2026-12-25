// Shared helpers for the API tests. It defines no tests of its own.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/http/app.js';
import { createLimiter } from '../src/auth/ratelimit.js';

export const ADMIN = { phone: '01700000000', password: 'admin-pass-123' };
export const PASSWORD = 'operator-pass-1';
export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
export const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
export const WEBP = Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'), Buffer.alloc(64)]);

/** A date `days` after today in Dhaka. */
export const inDays = days => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' })
  .format(new Date(Date.now() + days * 86400000));

export async function startApp(env = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'haorboard-api-'));
  const app = createApp(loadConfig({
    DATA_DIR: dir, SEED_DEMO_DATA: 'false', ADMIN_PHONE: ADMIN.phone, ADMIN_PASSWORD: ADMIN.password, ...env
  }));
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let operators = 0;

  const server = {
    app,
    db: app.db,
    base,
    client: () => client(base),
    resetLimits() { app.limiter = createLimiter(); },
    files: () => readdirSync(path.join(dir, 'media')),
    async close() {
      await app.close();
      rmSync(dir, { recursive: true, force: true });
    },
    async admin() {
      server.resetLimits();
      const c = client(base);
      assert.equal((await c.post('/api/auth/login', ADMIN)).status, 200);
      return c;
    },
    /** A newly registered, signed-in operator. */
    async operator(extra = {}) {
      server.resetLimits();
      const n = ++operators;
      const c = client(base);
      const phone = `017111${String(n).padStart(5, '0')}`;
      const res = await c.post('/api/auth/register', {
        name: `Operator ${n}`, business_name: `Haor Cruises ${n}`, phone, address: 'Sunamganj town',
        operating_location: 'Tahirpur', password: PASSWORD, ...extra
      });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      c.phone = phone;
      c.userId = res.body.user.id;
      return c;
    }
  };
  return server;
}

export function client(base) {
  let cookie = '';
  async function request(method, url, body, headers = {}) {
    const init = { method, headers: { ...headers } };
    if (cookie) init.headers.cookie = cookie;
    if (Buffer.isBuffer(body)) init.body = body;
    else if (body !== undefined) {
      init.body = JSON.stringify(body);
      init.headers['content-type'] = 'application/json';
    }
    const res = await fetch(base + url, init);
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.startsWith('hb_session=;') ? '' : set.split(';')[0];
    const content = await res.text();
    return { status: res.status, body: content ? JSON.parse(content) : null, headers: res.headers };
  }
  return {
    get cookie() { return cookie; },
    set cookie(value) { cookie = value; },
    get: url => request('GET', url),
    post: (url, body) => request('POST', url, body),
    patch: (url, body) => request('PATCH', url, body),
    put: (url, body) => request('PUT', url, body),
    delete: url => request('DELETE', url),
    upload: (url, buffer, type) => request('POST', url, buffer, { 'content-type': type })
  };
}

/** Asserts the status and returns the body. */
export async function ok(promise, status = 200) {
  const res = await promise;
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body;
}

export function addBoat(operator, fields = {}) {
  return ok(operator.post('/api/operator/boats', {
    name: 'Haor Queen', description: 'A houseboat on the haor.', location: 'Saheb Bari Ghat', ...fields
  }), 201);
}

export const addRoom = (operator, boatId, fields = {}) =>
  ok(operator.post(`/api/operator/boats/${boatId}/rooms`, { name: 'Cabin', capacity: 2, ...fields }), 201);
export const addTrip = (operator, boatId, fields = {}) =>
  ok(operator.post(`/api/operator/boats/${boatId}/trips`, { name: 'Trip', duration_type: 'overnight', ...fields }), 201);
export const addPrice = (operator, boatId, fields = {}) =>
  ok(operator.post(`/api/operator/boats/${boatId}/prices`, { amount: 5000, basis: 'person', ...fields }), 201);
export const addSchedule = (operator, boatId, fields = {}) =>
  ok(operator.post(`/api/operator/boats/${boatId}/schedules`, { departure_date: inDays(10), ...fields }), 201);

export async function publish(operator, admin, boatId) {
  const { listing_status: status } = await ok(operator.post(`/api/operator/boats/${boatId}/status`, { action: 'submit' }));
  if (status === 'pending') {
    await ok(admin.post(`/api/admin/listings/${boatId}/decision`, { action: 'approve' }));
  }
}
