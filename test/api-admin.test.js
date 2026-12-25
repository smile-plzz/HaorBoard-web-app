import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { PASSWORD, addBoat, ok, publish, startApp } from './api-harness.test.js';

let server;
let admin;
before(async () => {
  server = await startApp();
  admin = await server.admin();
});
after(() => server.close());
beforeEach(() => server.resetLimits());

const audit = () => server.db.prepare('SELECT action,entity_type,entity_id,detail FROM admin_actions ORDER BY id').all()
  .map(row => ({ ...row }));
const adminId = () => server.db.prepare("SELECT id FROM users WHERE role='admin'").get().id;

test('admin routes refuse operators and visitors', async () => {
  const operator = await server.operator();
  const boat = await addBoat(operator);
  const routes = [
    ['get', '/api/admin/overview'],
    ['get', '/api/admin/listings'],
    ['get', `/api/admin/listings/${boat.id}`],
    ['post', `/api/admin/listings/${boat.id}/decision`, { action: 'approve' }],
    ['get', '/api/admin/users'],
    ['post', `/api/admin/users/${operator.userId}/status`, { status: 'active' }],
    ['post', `/api/admin/users/${operator.userId}/reset-password`],
    ['get', '/api/admin/audit']
  ];
  const visitor = server.client();
  for (const [method, url, body] of routes) {
    assert.equal((await operator[method](url, body)).status, 403, url);
    assert.equal((await visitor[method](url, body)).status, 401, url);
  }
  assert.deepEqual(audit(), []);
});

test('listings are filtered, reviewed and every change is audited', async () => {
  const operator = await server.operator({ business_name: 'Megh Cruises' });
  const boat = await addBoat(operator, { name: 'Audit Boat' });
  await ok(operator.post(`/api/operator/boats/${boat.id}/status`, { action: 'submit' }));
  const pending = await ok(admin.get('/api/admin/listings?status=pending&q=megh'));
  assert.deepEqual([pending.total, pending.page, pending.pages], [1, 1, 1]);
  assert.deepEqual(Object.keys(pending.items[0]), ['id', 'slug', 'name', 'listing_status', 'status_reason',
    'edited_after_review', 'featured', 'is_demo', 'operator_id', 'operator_name', 'user_id', 'updated_at', 'submitted_at']);
  assert.equal(pending.items[0].user_id, operator.userId);

  const full = await ok(admin.get(`/api/admin/listings/${boat.id}`));
  assert.equal(full.name, 'Audit Boat');
  assert.equal(full.operator.business_name, 'Megh Cruises');
  assert.ok(!('password_hash' in full.operator));
  assert.equal((await admin.get('/api/admin/listings/99999')).status, 404);

  const decide = (action, reason) => admin.post(`/api/admin/listings/${boat.id}/decision`, { action, reason });
  assert.equal((await decide('delete')).status, 400);
  await ok(decide('approve'));
  await ok(operator.patch(`/api/operator/boats/${boat.id}`, { tagline: 'Changed' }));
  const edited = await ok(admin.get('/api/admin/listings?edited=1'));
  assert.deepEqual(edited.items.map(i => i.id), [boat.id]);
  let overview = await ok(admin.get('/api/admin/overview'));
  assert.deepEqual([overview.published, overview.edited, overview.pending, overview.suspended], [1, 1, 0, 0]);
  await ok(decide('mark_reviewed'));
  await ok(decide('feature'));
  await ok(decide('unfeature'));
  await ok(decide('suspend', 'Check the photos'));
  overview = await ok(admin.get('/api/admin/overview'));
  assert.deepEqual([overview.published, overview.edited, overview.suspended], [0, 0, 1]);
  assert.equal(overview.operators, overview.new_operators_7d);
  assert.equal(overview.users, overview.operators + 1);
  await ok(decide('reinstate'));

  assert.deepEqual(audit().map(row => row.action),
    ['approve', 'mark_reviewed', 'feature', 'unfeature', 'suspend', 'reinstate']);
  assert.deepEqual(audit()[4], { action: 'suspend', entity_type: 'listing', entity_id: boat.id, detail: 'Check the photos' });
  const log = await ok(admin.get('/api/admin/audit'));
  assert.equal(log.total, 6);
  assert.equal(log.items[0].action, 'reinstate');
  assert.equal(log.items[0].admin_name, 'Administrator');
  assert.deepEqual(Object.keys(log.items[0]),
    ['id', 'action', 'entity_type', 'entity_id', 'detail', 'created_at', 'admin_name']);
});

test('the operator directory is searchable and suspension ends sessions and sign-in', async () => {
  const operator = await server.operator({ name: 'Suspend Me' });
  const boat = await addBoat(operator);
  await publish(operator, admin, boat.id);
  const found = await ok(admin.get(`/api/admin/users?q=${operator.phone}`));
  assert.equal(found.total, 1);
  assert.deepEqual(Object.keys(found.items[0]), ['id', 'name', 'phone', 'email', 'role', 'status', 'created_at',
    'business_name', 'operating_location', 'address', 'boats']);
  assert.equal(found.items[0].boats, 1);

  assert.equal((await admin.post(`/api/admin/users/${adminId()}/status`, { status: 'suspended' })).status, 403);
  assert.equal((await admin.post(`/api/admin/users/${adminId()}/reset-password`)).status, 403);
  assert.equal((await admin.post('/api/admin/users/99999/status', { status: 'active' })).status, 404);
  assert.equal((await admin.post(`/api/admin/users/${operator.userId}/status`, { status: 'gone' })).status, 400);

  await ok(admin.post(`/api/admin/users/${operator.userId}/status`, { status: 'suspended', reason: 'Spam' }));
  assert.equal((await operator.get('/api/operator/boats')).status, 401);
  assert.equal(server.db.prepare('SELECT count(*) n FROM sessions WHERE user_id=?').get(operator.userId).n, 0);
  const login = await operator.post('/api/auth/login', { phone: operator.phone, password: PASSWORD });
  assert.equal(login.status, 403);
  const guess = await operator.post('/api/auth/login', { phone: operator.phone, password: 'wrong-password' });
  assert.equal(guess.status, 401, 'suspension is only disclosed to someone with the password');
  await ok(admin.post(`/api/admin/users/${operator.userId}/status`, { status: 'active' }));
  await ok(operator.post('/api/auth/login', { phone: operator.phone, password: PASSWORD }));
  assert.deepEqual(audit().slice(-2).map(row => [row.action, row.entity_type, row.entity_id, row.detail]), [
    ['suspend_user', 'user', operator.userId, 'Spam'], ['reactivate_user', 'user', operator.userId, '']
  ]);
});

test('a reset password works once and must be changed before anything else', async () => {
  const operator = await server.operator();
  const { temporary_password: temporary } = await ok(admin.post(`/api/admin/users/${operator.userId}/reset-password`));
  assert.ok(temporary.length >= 8);
  assert.equal((await operator.get('/api/operator/boats')).status, 401, 'old sessions end');
  assert.equal((await operator.post('/api/auth/login', { phone: operator.phone, password: PASSWORD })).status, 401);
  const signedIn = await ok(operator.post('/api/auth/login', { phone: operator.phone, password: temporary }));
  assert.equal(signedIn.user.must_change_password, true);
  const blocked = await operator.get('/api/operator/boats');
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'password_change_required');
  assert.equal((await operator.post('/api/auth/password',
    { current_password: temporary, new_password: temporary })).status, 400);
  await ok(operator.post('/api/auth/password', { current_password: temporary, new_password: 'brand-new-pass' }), 204);
  await ok(operator.get('/api/operator/boats'));

  const row = audit().at(-1);
  assert.deepEqual([row.action, row.entity_id, row.detail], ['reset_password', operator.userId, '']);
  assert.ok(!JSON.stringify(audit()).includes(temporary));
});
