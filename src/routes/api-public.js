// Public API. See docs/API.md.
import { HttpError } from '../http/errors.js';
import { recordContact } from '../domain/analytics.js';
import { getMeta, getPublicBoat, parseFilters, publicBoatId, searchBoats } from '../domain/catalog.js';
import { choice, validate } from '../domain/validation.js';

const WINDOW_MS = 10 * 60000;
const tooMany = () => new HttpError(429, 'Too many requests. Wait a few minutes and try again.');
const missing = () => new HttpError(404, 'This houseboat is not listed');

export function register(router) {
  router.get('/api/health', ctx => {
    ctx.db.prepare('SELECT 1').get();
    ctx.send(200, { ok: true });
  });

  router.get('/api/meta', ctx => ctx.send(200, getMeta(ctx.db)));

  router.get('/api/boats', ctx => ctx.send(200, searchBoats(ctx.app, parseFilters(ctx.query))));

  router.get('/api/boats/:slug', ctx => {
    const boat = getPublicBoat(ctx.app, ctx.params.slug);
    if (!boat) throw missing();
    ctx.send(200, boat);
  });

  router.post('/api/boats/:slug/contact', async ctx => {
    if (!ctx.limiter.hit(`contact:ip:${ctx.ip}`, 30, WINDOW_MS)) throw tooMany();
    const { type } = validate(await ctx.json(), { type: choice(['call', 'whatsapp'], { required: true }) });
    const boatId = publicBoatId(ctx.db, ctx.params.slug);
    if (!boatId) throw missing();
    if (!ctx.limiter.hit(`contact:${ctx.ip}:${boatId}`, 10, WINDOW_MS)) throw tooMany();
    recordContact(ctx.db, boatId, type, ctx.visitorHash());
    ctx.send(204);
  });
}
