import { el } from '/js/ui.js';
import { photoManager } from '/js/portal/photos.js';

export function photosStep(host, context) {
  host.replaceChildren(
    el('p', {}, 'Add clear photos of the boat: the outside, the deck, the dining space. The cover photo is shown first. Photos of single rooms go in the Rooms step.'),
    photoManager({ context, roomId: null, limit: 30 }));
}
