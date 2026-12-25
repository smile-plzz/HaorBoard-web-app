// Regression tests for defects found in the security and quality review.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../src/db/index.js';
import { hashPasswordSync } from '../src/auth/password.js';
import { PASSWORD, startApp } from './api-harness.test.js';

const TEMPORARY = 'temporary-pass-9';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createBoat(operator, extra = {}) {
  const res = await operator.post('/api/operator/boats',
    { name: 'Review Boat', description: 'As reviewed', location: 'Tahirpur', ...extra });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
}

/** Runs `change` immediately after the request's first read of `sql`, as a concurrent request could. */
function changeAfterRead(db, sql, change) {
  const prepare = db.prepare.bind(db);
  db.prepare = text => {
    const statement = prepare(text);
    if (text !== sql) return statement;
    return {
      get: (...args) => {
        const row = statement.get(...args);
        db.prepare = prepare;
        change(prepare);
        return row;
      }
    };
  };
}

/** What an administrator's password reset does to the account. */
const reset = userId => prepare => {
  prepare('UPDATE users SET password_hash=?,must_change_password=1 WHERE id=?')
    .run(hashPasswordSync(TEMPORARY), userId);
  prepare('DELETE FROM sessions WHERE user_id=?').run(userId);
};

test('a temporary password does not open the listing preview', async t => {
  const s = await startApp();
  t.after(() => s.close());
  const operator = await s.operator();
  const boat = await createBoat(operator);
  s.db.prepare('UPDATE users SET must_change_password=1 WHERE id=?').run(operator.userId);
  const res = await fetch(`${s.base}/operator/preview/${boat.id}`,
    { headers: { cookie: operator.cookie }, redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/login');
});

test('a password reset made during a password change is not overwritten', async t => {
  const s = await startApp();
  t.after(() => s.close());
  const operator = await s.operator();
  changeAfterRead(s.db, 'SELECT * FROM users WHERE id=?', reset(operator.userId));
  const res = await operator.post('/api/auth/password', { current_password: PASSWORD, new_password: 'attacker-pass-1' });
  assert.equal(res.status, 401);
  assert.equal((await operator.get('/api/auth/me')).body.user, null);
  const login = await s.client().post('/api/auth/login', { phone: operator.phone, password: TEMPORARY });
  assert.equal(login.status, 200);
});

test('a password reset made during sign-in stops the old password', async t => {
  const s = await startApp();
  t.after(() => s.close());
  const operator = await s.operator();
  changeAfterRead(s.db, 'SELECT * FROM users WHERE phone=?', reset(operator.userId));
  const client = s.client();
  const res = await client.post('/api/auth/login', { phone: operator.phone, password: PASSWORD });
  assert.equal(res.status, 401);
  assert.equal((await client.get('/api/auth/me')).body.user, null);
});

/** Sends the headers and half the body, runs `meanwhile`, then sends the rest. */
function slowRequest(base, method, url, cookie, body, meanwhile) {
  const payload = Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const req = http.request(base + url, {
      method, headers: { cookie, 'content-type': 'application/json', 'content-length': payload.length }
    }, res => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.write(payload.subarray(0, 5));
    pause(100).then(meanwhile).then(() => req.end(payload.subarray(5))).catch(reject);
  });
}

test('a request held open cannot act after the account is reset or suspended', async t => {
  const s = await startApp();
  t.after(() => s.close());
  const admin = await s.admin();
  for (const [action, body] of [['reset-password'], ['status', { status: 'suspended' }]]) {
    const operator = await s.operator();
    const status = await slowRequest(s.base, 'PATCH', '/api/operator/profile', operator.cookie,
      { contact_phone: '01999999999' },
      async () => assert.equal((await admin.post(`/api/admin/users/${operator.userId}/${action}`, body)).status, 200));
    assert.equal(status, 401, action);
    const row = s.db.prepare('SELECT contact_phone FROM operators WHERE user_id=?').get(operator.userId);
    assert.notEqual(row.contact_phone, '+8801999999999', action);
  }
});

test('an administrator cannot approve content that changed after it was read', async t => {
  const s = await startApp();
  t.after(() => s.close());
  const operator = await s.operator();
  const admin = await s.admin();
  const { id, slug } = await createBoat(operator);
  await operator.post(`/api/operator/boats/${id}/status`, { action: 'submit' });
  const decide = (action, seen) => admin.post(`/api/admin/listings/${id}/decision`, { action, seen_updated_at: seen });
  const read = async () => (await admin.get(`/api/admin/listings/${id}`)).body.updated_at;

  let seen = await read();
  await pause(5);
  await operator.patch(`/api/operator/boats/${id}`, { description: 'Swapped in after the review' });
  let res = await decide('approve', seen);
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'listing_changed');
  assert.equal((await s.client().get(`/api/boats/${slug}`)).status, 404);
  assert.equal((await decide('approve', await read())).status, 200);

  seen = await read();
  await pause(5);
  await operator.patch(`/api/operator/boats/${id}`, { tagline: 'Changed again' });
  res = await decide('mark_reviewed', seen);
  assert.equal(res.status, 409);
  assert.equal(s.db.prepare('SELECT edited_after_review AS flag FROM boats WHERE id=?').get(id).flag, 1);
});

test('the administrator screen says which version it is deciding on', async t => {
  const s = await startApp();
  t.after(() => s.close());
  const script = await (await fetch(`${s.base}/js/admin/detail.js`)).text();
  assert.match(script, /seen_updated_at: boat\.updated_at/);
});

test('migration copes with prototype boats whose addresses would collide', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'haorboard-'));
  const old = new DatabaseSync(path.join(dir, 'haorboard.sqlite'));
  old.exec(`CREATE TABLE boats (id INTEGER PRIMARY KEY, name TEXT NOT NULL, tagline TEXT NOT NULL,
    description TEXT NOT NULL, departure_point TEXT NOT NULL, duration TEXT NOT NULL, highlights TEXT NOT NULL,
    theme TEXT NOT NULL)`);
  const add = old.prepare("INSERT INTO boats VALUES (?,?,'','','','','','blue')");
  for (const [id, name] of [[1, 'Padma'], [2, 'Padma 3'], [3, 'Padma']]) add.run(id, name);
  old.close();
  const db = openDatabase({ dataDir: dir, isProduction: true });
  const slugs = db.prepare('SELECT slug FROM boats ORDER BY id').all().map(row => row.slug);
  db.close();
  rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(slugs, ['padma', 'padma-3', 'padma-4']);
});
