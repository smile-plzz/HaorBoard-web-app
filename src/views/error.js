import { html } from './html.js';
import { layout } from './layout.js';

const COPY = {
  401: ['Please sign in', 'Sign in to see this page.'],
  403: ['You do not have access to this', 'Sign in with a different account, or go back to the home page.'],
  404: ['We could not find that page', 'The listing may have been removed, or the link may be wrong.'],
  413: ['That file is too large', 'Choose a smaller file and try again.'],
  429: ['Too many tries', 'Please wait a little, then try again.'],
  500: ['Something went wrong', 'The problem is on our side. Please try again in a moment.']
};
const GENERIC = new Set(['Not found', 'Unexpected server error']);

export function errorPage(status, message) {
  const [title, fallback] = COPY[status] ?? COPY[status >= 500 ? 500 : 404];
  const detail = message && !GENERIC.has(message) ? message : fallback;
  return layout({
    title: `${title} (${status})`,
    noindex: true,
    body: html`<div class="container container--narrow error-page"><div class="empty-state">
<img class="empty-state__art" src="/img/empty-boat.svg" alt="" width="240" height="150">
<p class="error-page__code">Error ${status}</p>
<h1 class="empty-state__title">${title}</h1>
<p>${detail}</p>
<div class="btn-row">${status === 401
    ? html`<a class="btn btn--primary" href="/login">Sign in</a><a class="btn btn--secondary" href="/">Back to home</a>`
    : html`<a class="btn btn--primary" href="/boats">Browse boats</a><a class="btn btn--secondary" href="/">Back to home</a>`}</div>
</div></div>`
  });
}
