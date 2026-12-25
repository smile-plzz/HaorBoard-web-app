import { html } from './html.js';
import { layout } from './layout.js';

export function errorPage(status, message) {
  return layout({ title: `${status} — HaorBoard`, noindex: true, body: html`<main><h1>${status}</h1><p>${message}</p><p><a href="/">Back to the home page</a></p></main>` });
}
