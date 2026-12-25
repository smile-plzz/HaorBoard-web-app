// The operator portal shell. /js/portal/app.js draws each screen inside #portal-view.
import { html } from '../html.js';
import { layout } from '../layout.js';
import { alertBox, linkTabs, loading } from '../components.js';

export function areaPage({ user, title, script, label, links }) {
  return layout({
    title,
    noindex: true,
    user,
    styles: ['/css/portal.css'],
    scripts: [script],
    body: html`<div class="container portal-app">
<div class="portal-bar">${linkTabs({ label, items: links })}<button class="btn btn--quiet btn--sm" type="button" data-sign-out>Sign out</button></div>
<noscript>${alertBox({ tone: 'warning', message: 'This page needs JavaScript. Turn it on in your browser, then reload.' })}</noscript>
<div id="portal-view"><div class="portal-page"><header class="page-header"><h1>${title}</h1></header>${loading()}</div></div>
</div>`
  });
}

export function portalPage({ user }) {
  return areaPage({
    user,
    title: 'Your dashboard',
    script: '/js/portal/app.js',
    label: 'Your account',
    links: [
      { href: '#/', label: 'Home' },
      { href: '#/boats', label: 'My boats' },
      { href: '#/profile', label: 'My profile' }
    ]
  });
}
