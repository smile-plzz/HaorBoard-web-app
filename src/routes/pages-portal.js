// Account pages: register, sign in, the operator portal and the administrator area.
// The API does the real access checks; these redirects only send people to the right page.
import { loginPage, passwordPage, registerPage } from '../views/pages/auth.js';
import { portalPage } from '../views/pages/portal.js';
import { adminPage } from '../views/pages/admin.js';

const homeFor = user => (user.role === 'admin' ? '/admin' : '/operator');

export function register(router) {
  router.get('/register', ctx => {
    const { user } = ctx;
    if (!user) return ctx.html(200, registerPage());
    ctx.redirect(user.must_change_password ? '/login' : homeFor(user));
  });

  // /login is also where an account with a temporary password has to choose a new one.
  router.get('/login', ctx => {
    const { user } = ctx;
    if (!user) return ctx.html(200, loginPage());
    if (user.must_change_password) return ctx.html(200, passwordPage({ user }));
    ctx.redirect(homeFor(user));
  });

  const area = (path, role, view) => router.get(path, ctx => {
    const { user } = ctx;
    if (!user) return ctx.redirect(`/login?next=${encodeURIComponent(path)}`);
    if (user.must_change_password) return ctx.redirect('/login');
    if (user.role !== role) return ctx.redirect(homeFor(user));
    ctx.html(200, view({ user }));
  });
  area('/operator', 'operator', portalPage);
  area('/admin', 'admin', adminPage);
}
