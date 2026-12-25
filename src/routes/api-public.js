export function register(router) {
  router.get('/api/health', ctx => {
    ctx.db.prepare('SELECT 1').get();
    ctx.send(200, { ok: true });
  });
}
