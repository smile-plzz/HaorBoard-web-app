// Traveller pages: home, catalogue, boat page and the operator's preview of it.
import { featuredBoats, getMeta, getPreviewBoat, getPublicBoat, parseFilters, searchBoats } from '../domain/catalog.js';
import { recordView } from '../domain/analytics.js';
import { ownerOfBoat } from '../domain/boats.js';
import { HttpError } from '../http/errors.js';
import { homePage } from '../views/pages/home.js';
import { boatsPage, knownFilters } from '../views/pages/boats.js';
import { boatPage } from '../views/pages/boat.js';

const FEATURED = 6;
const notFound = () => new HttpError(404, 'Not found');
const isOwnerOrAdmin = (ctx, boatId) =>
  Boolean(ctx.user) && (ctx.user.role === 'admin' || ownerOfBoat(ctx.db, boatId) === ctx.user.id);

export function register(router) {
  router.get('/', ctx => {
    if (ctx.query.get('showcase') === 'nautilus') return ctx.redirect('/boats/nautilus', 301);
    ctx.html(200, homePage({
      boats: featuredBoats(ctx.app, FEATURED), meta: getMeta(ctx.db), baseUrl: ctx.baseUrl, user: ctx.user
    }));
  });

  router.get('/boats', ctx => {
    const meta = getMeta(ctx.db);
    const filters = knownFilters(parseFilters(ctx.query), meta);
    ctx.html(200, boatsPage({
      filters, meta, result: searchBoats(ctx.app, filters), baseUrl: ctx.baseUrl, user: ctx.user
    }));
  });

  router.get('/boats/:slug', ctx => {
    const boat = getPublicBoat(ctx.app, ctx.params.slug);
    if (!boat) throw notFound();
    // Only travellers count: not demonstration listings, not the owner or an administrator.
    if (ctx.req.method === 'GET' && !boat.is_demo && !isOwnerOrAdmin(ctx, boat.id)) {
      recordView(ctx.db, boat.id, ctx.visitorHash());
    }
    ctx.html(200, boatPage(boat, { baseUrl: ctx.baseUrl, user: ctx.user }));
  });

  router.get('/operator/preview/:id', ctx => {
    if (!ctx.user || ctx.user.must_change_password) return ctx.redirect('/login');
    const id = /^[1-9]\d{0,11}$/.test(ctx.params.id) ? Number(ctx.params.id) : null;
    // Someone else's boat looks exactly like a missing one.
    if (!id || !isOwnerOrAdmin(ctx, id)) throw notFound();
    const boat = getPreviewBoat(ctx.app, id);
    if (!boat) throw notFound();
    ctx.html(200, boatPage(boat, { baseUrl: ctx.baseUrl, user: ctx.user, preview: true }));
  });
}
