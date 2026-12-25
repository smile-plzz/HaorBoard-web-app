// Operator API. See docs/API.md. Every record is loaded through the signed-in operator's id.
import { profileView, updateProfile } from '../domain/accounts.js';
import {
  boatRecord, changeOwnStatus, createBoat, createPrice, createRoom, createSchedule, createTrip, deletePrice,
  deleteRoom, deleteSchedule, deleteTrip, listOperatorBoats, markEdited, operatorFor, operatorOverview, ownedBoat,
  ownedChild, updateBoat, updatePrice, updateRoom, updateSchedule, updateTrip
} from '../domain/boats.js';
import { addPhoto, deleteStored, reorderPhotos, updatePhoto } from '../domain/media.js';
import { transaction } from '../db/index.js';
import { paramId } from '../domain/validation.js';

/** Signs the operator in and passes their profile row to the handler. */
const operatorRoute = handler => ctx => {
  const user = ctx.requireRole('operator');
  return handler(ctx, operatorFor(ctx.db, user.id), user);
};

// The body is read before the record is loaded, so nothing can change between the check and the write.
const boatFrom = (ctx, operator) => ownedBoat(ctx.db, operator.id, paramId(ctx.params.id));
const childFrom = (ctx, operator, table) => ownedChild(ctx.db, table, operator.id, paramId(ctx.params.id));

function childRoutes(router, { path, table, create, change, remove }) {
  router.post(`/api/operator/boats/:id/${path}`, operatorRoute(async (ctx, operator) => {
    const body = await ctx.json();
    ctx.send(201, { id: create(ctx.db, boatFrom(ctx, operator), body) });
  }));
  router.patch(`/api/operator/${path}/:id`, operatorRoute(async (ctx, operator) => {
    const body = await ctx.json();
    const row = childFrom(ctx, operator, table);
    change(ctx.db, row, body);
    ctx.send(200, { id: row.id });
  }));
  router.delete(`/api/operator/${path}/:id`, operatorRoute(async (ctx, operator) => {
    await remove(ctx.app, childFrom(ctx, operator, table));
    ctx.send(204);
  }));
}

export function register(router) {
  router.get('/api/operator/overview', operatorRoute((ctx, operator) => {
    ctx.send(200, operatorOverview(ctx.db, operator.id));
  }));

  router.get('/api/operator/profile', operatorRoute((ctx, operator, user) => {
    ctx.send(200, profileView(ctx.db, user.id));
  }));
  router.patch('/api/operator/profile', operatorRoute(async (ctx, operator, user) => {
    updateProfile(ctx.db, user.id, await ctx.json());
    ctx.send(200, profileView(ctx.db, user.id));
  }));

  router.get('/api/operator/boats', operatorRoute((ctx, operator) => {
    ctx.send(200, { items: listOperatorBoats(ctx.app, operator.id) });
  }));
  router.post('/api/operator/boats', operatorRoute(async (ctx, operator) => {
    ctx.send(201, createBoat(ctx.db, operator.id, await ctx.json()));
  }));
  router.get('/api/operator/boats/:id', operatorRoute((ctx, operator) => {
    ctx.send(200, boatRecord(ctx.app, boatFrom(ctx, operator).id));
  }));
  router.patch('/api/operator/boats/:id', operatorRoute(async (ctx, operator) => {
    const body = await ctx.json();
    const boat = boatFrom(ctx, operator);
    updateBoat(ctx.db, boat, body);
    ctx.send(200, { id: boat.id });
  }));
  router.post('/api/operator/boats/:id/status', operatorRoute(async (ctx, operator) => {
    const body = await ctx.json();
    const boat = boatFrom(ctx, operator);
    ctx.send(200, { id: boat.id, listing_status: changeOwnStatus(ctx.db, boat, operator, body) });
  }));

  childRoutes(router, {
    path: 'rooms', table: 'rooms', create: createRoom, change: updateRoom, remove: deleteRoom
  });
  childRoutes(router, {
    path: 'trips', table: 'trips', create: createTrip, change: updateTrip,
    remove: (app, row) => deleteTrip(app.db, row)
  });
  childRoutes(router, {
    path: 'prices', table: 'prices', create: createPrice, change: updatePrice,
    remove: (app, row) => deletePrice(app.db, row)
  });
  childRoutes(router, {
    path: 'schedules', table: 'departure_schedules', create: createSchedule, change: updateSchedule,
    remove: (app, row) => deleteSchedule(app.db, row)
  });

  router.post('/api/operator/boats/:id/media', operatorRoute(async (ctx, operator) => {
    const boat = boatFrom(ctx, operator);
    const photo = await addPhoto(ctx.app, boat.id, {
      req: ctx.req,
      query: ctx.query,
      read: ctx.raw,
      save: () => markEdited(ctx.db, boat.id)
    });
    ctx.send(201, photo);
  }));
  router.put('/api/operator/boats/:id/media/order', operatorRoute(async (ctx, operator) => {
    const body = await ctx.json();
    const boat = boatFrom(ctx, operator);
    transaction(ctx.db, () => {
      reorderPhotos(ctx.db, boat.id, body);
      markEdited(ctx.db, boat.id);
    });
    ctx.send(200, { id: boat.id });
  }));
  router.patch('/api/operator/media/:id', operatorRoute(async (ctx, operator) => {
    const body = await ctx.json();
    const photo = childFrom(ctx, operator, 'media');
    transaction(ctx.db, () => {
      if (updatePhoto(ctx.db, photo, body)) markEdited(ctx.db, photo.boat_id);
    });
    ctx.send(200, { id: photo.id });
  }));
  router.delete('/api/operator/media/:id', operatorRoute(async (ctx, operator) => {
    const photo = childFrom(ctx, operator, 'media');
    transaction(ctx.db, () => {
      ctx.db.prepare('DELETE FROM media WHERE id=?').run(photo.id);
      markEdited(ctx.db, photo.boat_id);
    });
    await deleteStored(ctx.storage, [photo.storage_key]);
    ctx.send(204);
  }));
}
