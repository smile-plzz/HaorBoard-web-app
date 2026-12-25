// The shared boat card in the grid used by the home and search pages.
import { html } from './html.js';
import { boatCard } from './components.js';

export const boatGrid = (items, options) =>
  html`<div class="grid grid--3">${items.map(item => boatCard(item, options))}</div>`;
