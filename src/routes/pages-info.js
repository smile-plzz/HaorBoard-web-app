// Information pages, crawler files and legacy redirects.
import { publicListingSlugs } from '../domain/catalog.js';
import {
  howItWorksPage, aboutPage, privacyPage, listYourBoatPage, sitemapXml, robotsTxt
} from '../views/pages/info.js';

export function register(router) {
  for (const [path, view] of [
    ['/how-it-works', howItWorksPage],
    ['/about', aboutPage],
    ['/privacy', privacyPage],
    ['/list-your-boat', listYourBoatPage]
  ]) {
    router.get(path, ctx => ctx.html(200, view({ baseUrl: ctx.baseUrl, user: ctx.user })));
  }
  router.get('/sitemap.xml', ctx => ctx.text(200, sitemapXml(ctx.baseUrl, publicListingSlugs(ctx.db)),
    'application/xml; charset=utf-8'));
  router.get('/robots.txt', ctx => ctx.text(200, robotsTxt(ctx.baseUrl)));
  router.get('/owner', ctx => ctx.redirect('/operator', 301));
}
