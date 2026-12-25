import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JPEG, addBoat, ok, publish, startApp } from './api-harness.test.js';
import { MAX_OPERATOR_BYTES } from '../src/domain/media.js';

test('changes to a public profile are flagged, and a live listing keeps what it needs', async () => {
  const server = await startApp();
  try {
    const operator = await server.operator();
    const admin = await server.admin();
    const { id } = await addBoat(operator);
    await publish(operator, admin, id);
    const flagged = () => server.db.prepare('SELECT edited_after_review e FROM boats WHERE id=?').get(id).e;

    await ok(operator.patch('/api/operator/profile', { address: 'A new private address' }));
    assert.equal(flagged(), 0);
    await ok(operator.patch('/api/operator/profile', { contact_phone: '01822222222' }));
    assert.equal(flagged(), 1);

    await ok(operator.patch('/api/operator/profile', { contact_phone: '', whatsapp: '' }), 400);
    await ok(operator.patch(`/api/operator/boats/${id}`, { description: '' }), 400);
    await ok(operator.patch(`/api/operator/boats/${id}`, { location: '' }), 400);

    await ok(operator.post(`/api/operator/boats/${id}/status`, { action: 'unpublish' }));
    await ok(operator.patch(`/api/operator/boats/${id}`, { description: '' }));
    await ok(operator.patch('/api/operator/profile', { contact_phone: '', whatsapp: '' }));
  } finally {
    await server.close();
  }
});

test('an archived listing can still be suspended and then needs review again', async () => {
  const server = await startApp();
  try {
    const operator = await server.operator();
    const admin = await server.admin();
    const { id } = await addBoat(operator);
    await publish(operator, admin, id);
    await ok(operator.post(`/api/operator/boats/${id}/status`, { action: 'archive' }));
    await ok(admin.post(`/api/admin/listings/${id}/decision`, { action: 'suspend', reason: 'Misleading' }));
    await ok(operator.post(`/api/operator/boats/${id}/status`, { action: 'restore' }), 409);
    await ok(admin.post(`/api/admin/listings/${id}/decision`, { action: 'reinstate' }));
    const result = await ok(operator.post(`/api/operator/boats/${id}/status`, { action: 'submit' }));
    assert.equal(result.listing_status, 'pending');
  } finally {
    await server.close();
  }
});

test('one operator cannot store more than the photo quota', async () => {
  const server = await startApp();
  try {
    const operator = await server.operator();
    const { id } = await addBoat(operator);
    server.db.prepare(`INSERT INTO media (boat_id,storage_key,content_type,bytes,created_at) VALUES (?,?,?,?,?)`)
      .run(id, 'f'.repeat(32) + '.jpg', 'image/jpeg', MAX_OPERATOR_BYTES - 10, Date.now());
    const second = await addBoat(operator, { name: 'Second boat' });
    const res = await operator.upload(`/api/operator/boats/${second.id}/media`, JPEG, 'image/jpeg');
    assert.equal(res.status, 409);
    assert.match(res.body.error, /photo space is full/);
    const other = await server.operator();
    const boat = await addBoat(other, { name: 'Other boat' });
    await ok(other.upload(`/api/operator/boats/${boat.id}/media`, JPEG, 'image/jpeg'), 201);
  } finally {
    await server.close();
  }
});
