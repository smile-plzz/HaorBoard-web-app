import { html } from './html.js';

/** Stub. Replaced by the design system. See docs/API.md for the signature. */
export function layout({ title, body }) {
  return html`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;
}
