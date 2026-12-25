// Admin API. See docs/API.md.
import {
  adminListing, adminListings, adminOverview, adminUsers, auditLog, decide, resetPassword, setUserStatus
} from '../domain/moderation.js';
import { paramId } from '../domain/validation.js';

const adminRoute = handler => ctx => handler(ctx, ctx.requireRole('admin'));

export function register(router) {
  router.get('/api/admin/overview', adminRoute(ctx => ctx.send(200, adminOverview(ctx.db))));
  router.get('/api/admin/listings', adminRoute(ctx => ctx.send(200, adminListings(ctx.db, ctx.query))));
  router.get('/api/admin/listings/:id', adminRoute(ctx => {
    ctx.send(200, adminListing(ctx.app, paramId(ctx.params.id)));
  }));
  router.post('/api/admin/listings/:id/decision', adminRoute(async (ctx, admin) => {
    const body = await ctx.json();
    ctx.send(200, decide(ctx.db, admin.id, paramId(ctx.params.id), body));
  }));
  router.get('/api/admin/users', adminRoute(ctx => ctx.send(200, adminUsers(ctx.db, ctx.query))));
  router.post('/api/admin/users/:id/status', adminRoute(async (ctx, admin) => {
    const body = await ctx.json();
    ctx.send(200, setUserStatus(ctx.db, admin.id, paramId(ctx.params.id), body));
  }));
  router.post('/api/admin/users/:id/reset-password', adminRoute(async (ctx, admin) => {
    ctx.send(200, await resetPassword(ctx.db, admin.id, paramId(ctx.params.id)));
  }));
  router.get('/api/admin/audit', adminRoute(ctx => ctx.send(200, auditLog(ctx.db, ctx.query))));
}
