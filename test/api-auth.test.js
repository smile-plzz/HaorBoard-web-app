import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN, PASSWORD, ok, startApp } from './api-harness.test.js';

let server;
before(async () => { server = await startApp(); });
after(() => server.close());
beforeEach(() => server.resetLimits());

const signup = {
  name: 'Rahim Uddin', phone: '01811-222333', address: 'Hason Nagar, Sunamganj', operating_location: 'Tahirpur',
  password: PASSWORD
};

test('register signs in an operator, normalizes numbers and ignores a requested role', async () => {
  const c = server.client();
  const res = await c.post('/api/auth/register', {
    ...signup, whatsapp: '+880 1911 222333', email: 'Rahim@Example.com', role: 'admin'
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.match(res.headers.get('set-cookie'), /^hb_session=.+HttpOnly; SameSite=Lax; Path=\//);
  assert.deepEqual(Object.keys(res.body.user), ['id', 'name', 'phone', 'email', 'role', 'must_change_password']);
  assert.equal(res.body.user.role, 'operator');
  assert.equal(res.body.user.phone, '+8801811222333');
  assert.equal(res.body.user.email, 'rahim@example.com');
  assert.equal(res.body.user.must_change_password, false);
  assert.equal(res.body.operator.business_name, 'Rahim Uddin');
  assert.equal(res.body.operator.contact_phone, '+8801811222333');
  assert.equal(res.body.operator.whatsapp, '+8801911222333');
  assert.equal((await ok(c.get('/api/auth/me'))).user.id, res.body.user.id);
  assert.ok(!JSON.stringify(res.body).includes('scrypt'));
});

test('registration reports field errors and duplicate numbers', async () => {
  const c = server.client();
  const bad = await c.post('/api/auth/register', { name: 'A', phone: '12345', password: 'short', email: 'nope' });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.fields).sort(),
    ['address', 'email', 'name', 'operating_location', 'password', 'phone']);
  const again = await c.post('/api/auth/register', signup);
  assert.equal(again.status, 409);
  assert.ok(again.body.fields.phone);
  const sameEmail = await c.post('/api/auth/register', { ...signup, phone: '01811222334', email: 'rahim@example.com' });
  assert.equal(sameEmail.status, 409);
  assert.ok(sameEmail.body.fields.email);
  assert.equal((await c.post('/api/auth/register', { ...signup, phone: '01811222335', password: 'x'.repeat(201) })).status, 400);
  assert.equal(c.cookie, '');
});

test('login does not reveal whether a number has an account, and logout ends the session', async () => {
  const c = server.client();
  const wrong = await c.post('/api/auth/login', { phone: signup.phone, password: 'wrong-password' });
  const unknown = await c.post('/api/auth/login', { phone: '01999999999', password: 'wrong-password' });
  assert.equal(wrong.status, 401);
  assert.deepEqual([unknown.status, unknown.body], [wrong.status, wrong.body]);

  await ok(c.post('/api/auth/login', { phone: '+8801811222333', password: PASSWORD }));
  const cookie = c.cookie;
  assert.ok((await ok(c.get('/api/auth/me'))).operator);
  await ok(c.post('/api/auth/logout'), 204);
  assert.deepEqual(await ok(c.get('/api/auth/me')), { user: null, operator: null });
  c.cookie = cookie;
  assert.deepEqual(await ok(c.get('/api/auth/me')), { user: null, operator: null });
});

test('changing the password signs out other sessions and keeps this one', async () => {
  const operator = await server.operator();
  const other = server.client();
  await ok(other.post('/api/auth/login', { phone: operator.phone, password: PASSWORD }));

  const wrong = await operator.post('/api/auth/password', { current_password: 'nope-nope', new_password: 'a-new-password' });
  assert.equal(wrong.status, 400);
  assert.ok(wrong.body.fields.current_password);
  assert.equal((await operator.post('/api/auth/password', { current_password: PASSWORD, new_password: 'short' })).status, 400);
  assert.equal((await server.client().post('/api/auth/password', {})).status, 401);

  await ok(operator.post('/api/auth/password', { current_password: PASSWORD, new_password: 'a-new-password' }), 204);
  assert.ok((await ok(operator.get('/api/auth/me'))).user);
  assert.equal((await ok(other.get('/api/auth/me'))).user, null);
  server.resetLimits();
  assert.equal((await other.post('/api/auth/login', { phone: operator.phone, password: PASSWORD })).status, 401);
  await ok(other.post('/api/auth/login', { phone: operator.phone, password: 'a-new-password' }));
});

test('login is limited per number and per address', async () => {
  const c = server.client();
  const attempt = phone => c.post('/api/auth/login', { phone, password: 'wrong-password' });
  for (let i = 0; i < 10; i++) assert.equal((await attempt(ADMIN.phone)).status, 401);
  assert.equal((await attempt(ADMIN.phone)).status, 429);
  assert.equal((await c.post('/api/auth/login', ADMIN)).status, 429, 'even the right password waits');
  assert.equal((await attempt('01900000001')).status, 401, 'another number is unaffected');

  server.resetLimits();
  for (let i = 0; i < 30; i++) assert.equal((await attempt(`019000001${String(i).padStart(2, '0')}`)).status, 401);
  assert.equal((await attempt('01900000999')).status, 429);
});

test('registration is limited per address', async () => {
  const c = server.client();
  for (let i = 0; i < 10; i++) assert.equal((await c.post('/api/auth/register', signup)).status, 409);
  assert.equal((await c.post('/api/auth/register', signup)).status, 429);
});
