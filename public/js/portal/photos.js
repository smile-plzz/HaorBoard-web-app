// Photos: always redrawn in the browser before upload, so the original file (and the place it
// was taken) never leaves the phone.
import { el, setBusy, toast } from '/js/ui.js';
import { alertEl, call, confirmDialog, field, plural, uid, watch } from '/js/portal/common.js';

export const MAX_SIDE = 1600;
const MAX_BYTES = 5 * 1024 * 1024;
const UNREADABLE = 'could not be read. Choose a JPG or PNG photo. On an iPhone, a screenshot of the photo also works.';

class PhotoError extends Error {}

async function decode(file) {
  if ('createImageBitmap' in window) {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { image: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch { /* fall back to an <img> */ }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new PhotoError(UNREADABLE);
  }
  return { image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

const toJpeg = (canvas, quality) => new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));

/** A fresh JPEG, the right way up, at most 1600px on the long side and without any metadata. */
export async function prepareImage(file) {
  if (file.type && !file.type.startsWith('image/')) throw new PhotoError('is not a photo.');
  const source = await decode(file);
  try {
    if (!source.width || !source.height) throw new PhotoError(UNREADABLE);
    let side = Math.min(MAX_SIDE, Math.max(source.width, source.height));
    const canvas = document.createElement('canvas');
    let blob = null;
    for (const quality of [0.85, 0.75, 0.65]) {
      const scale = side / Math.max(source.width, source.height);
      canvas.width = Math.max(1, Math.round(source.width * scale));
      canvas.height = Math.max(1, Math.round(source.height * scale));
      const drawing = canvas.getContext('2d');
      drawing.fillStyle = '#fff'; // see-through areas would otherwise turn black
      drawing.fillRect(0, 0, canvas.width, canvas.height);
      drawing.imageSmoothingQuality = 'high';
      drawing.drawImage(source.image, 0, 0, canvas.width, canvas.height);
      blob = await toJpeg(canvas, quality);
      if (blob && blob.size <= MAX_BYTES) break;
      side = Math.round(side * 0.8);
    }
    canvas.width = 0; // frees memory on small phones
    canvas.height = 0;
    if (!blob || blob.type !== 'image/jpeg' || blob.size > MAX_BYTES) throw new PhotoError(UNREADABLE);
    return blob;
  } finally {
    source.close();
  }
}

// Stops the browser opening a photo that is dropped just outside the drop area.
for (const type of ['dragover', 'drop']) {
  window.addEventListener(type, event => {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
  });
}

const DRAG_TYPE = 'application/x-haorboard-photo';

/** The gallery of one boat (roomId null) or of one room. */
export function photoManager({ context, roomId, limit, onChange }) {
  const mine = () => context.boat.photos.filter(photo => photo.room_id === roomId);
  let photos = mine();
  const pending = [];
  const captions = new Map(); // unsaved caption text by photo id
  let working = false;

  const problems = el('div', { class: 'stack stack--sm', role: 'status' });
  const busyText = el('span');
  const busy = el('p', { class: 'loading', role: 'status', hidden: true },
    el('span', { class: 'spinner', 'aria-hidden': 'true' }), busyText);
  const tray = el('div', { class: 'portal-tray' });
  const gallery = el('div');
  const count = el('p', { class: 'muted small', role: 'status' });
  const input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true, id: uid('photos') });
  const drop = el('label', { class: 'upload portal-drop' },
    el('span', { class: 'upload__title' }, 'Add photos'),
    el('span', { class: 'upload__help' }, 'Tap to choose, or drag photos here. They are made smaller on this device before sending, and location details are removed.'),
    input);
  const root = el('div', { class: 'stack' }, drop, count, problems, busy, tray, gallery);
  watch(root, () => pending.length > 0 || captions.size > 0);

  const report = message => problems.append(alertEl('danger', null, message));

  async function add(files) {
    if (!files.length) return;
    if (working) {
      toast('Wait for the current photos to finish, then add more.');
      return;
    }
    working = true;
    problems.replaceChildren();
    busyText.textContent = 'Preparing photos…';
    busy.hidden = false;
    let room = limit - photos.length - pending.length;
    for (const file of files) {
      if (room <= 0) {
        report(`You can add at most ${limit} photos here. Delete one to add another.`);
        break;
      }
      try {
        const blob = await prepareImage(file);
        pending.push({ blob, url: URL.createObjectURL(blob), caption: '', name: file.name, error: '' });
        room -= 1;
        drawTray();
      } catch (error) {
        if (!(error instanceof PhotoError)) console.error(error);
        report(`“${file.name}” ${error instanceof PhotoError ? error.message : UNREADABLE}`);
      }
    }
    busy.hidden = true;
    working = false;
    drawTray();
    tray.querySelector('.btn--primary')?.scrollIntoView({ block: 'nearest' });
  }

  function discard(item) {
    URL.revokeObjectURL(item.url);
    pending.splice(pending.indexOf(item), 1);
    drawTray();
  }

  function drawTray() {
    if (!pending.length) {
      tray.replaceChildren();
      return;
    }
    const send = el('button', { class: 'btn btn--primary', type: 'button', onClick: () => upload(send) },
      `Add ${plural(pending.length, 'photo')}`);
    setBusy(send, working);
    tray.replaceChildren(el('div', { class: 'panel panel--tinted' },
      el('h3', { class: 'panel__title' }, 'Ready to add'),
      el('ul', { class: 'gallery gallery--manage' }, pending.map((item, i) => {
        const caption = field({ name: 'caption', label: 'Caption', optional: true, value: item.caption, attrs: { maxlength: 160 } });
        caption.querySelector('input').addEventListener('input', event => { item.caption = event.target.value; });
        return el('li', { class: 'gallery__item' },
          el('img', { src: item.url, alt: `New photo ${i + 1}` }),
          el('div', { class: 'portal-caption' }, caption,
            item.error && el('p', { class: 'field__error' }, item.error)),
          el('div', { class: 'gallery__actions' },
            el('button', { class: 'btn btn--quiet btn--sm', type: 'button', onClick: () => discard(item) }, 'Remove')));
      })),
      el('div', { class: 'form-actions mt-sm' }, send)));
  }

  async function upload(button) {
    if (working) return;
    working = true;
    setBusy(button, true);
    problems.replaceChildren();
    busy.hidden = false;
    let added = 0;
    for (const item of [...pending]) {
      if (!pending.includes(item)) continue; // removed while earlier photos were being sent
      busyText.textContent = `Sending photos… ${plural(pending.length, 'photo')} left`;
      const query = new URLSearchParams({ caption: item.caption.trim() });
      if (roomId !== null) query.set('room_id', roomId);
      try {
        await call(`/api/operator/boats/${context.id}/media?${query}`, { method: 'POST', body: item.blob });
        added += 1;
        discard(item);
      } catch (error) {
        item.error = `Not added. ${error.message}`;
        report(error.message);
        break;
      }
    }
    if (added) {
      toast(`${plural(added, 'photo')} added`, { tone: 'success' });
      await reload();
    }
    busy.hidden = true;
    working = false;
    drawTray();
  }

  async function reload() {
    await context.reload();
    photos = mine();
    draw();
    onChange?.();
  }

  /** Runs a change on the server, then shows what the server has. */
  async function change(button, request, done) {
    setBusy(button, true);
    try {
      await request();
      if (done) toast(done, { tone: 'success' });
    } catch (error) {
      toast(error.message, { tone: 'danger' });
    }
    await reload();
  }

  async function reorder(from, to, focus) {
    if (to < 0 || to >= photos.length || from === to || working) return;
    working = true;
    const next = [...photos];
    next.splice(to, 0, ...next.splice(from, 1));
    photos = next;
    draw();
    try {
      await call(`/api/operator/boats/${context.id}/media/order`, {
        method: 'PUT', body: { ids: next.map(p => p.id), room_id: roomId }
      });
      toast('Order saved', { tone: 'success', duration: 2500 });
    } catch (error) {
      toast(error.message, { tone: 'danger' });
    }
    await reload();
    working = false;
    if (focus) {
      const item = gallery.querySelector(`[data-id="${focus.id}"]`);
      const button = item?.querySelector(`[data-move="${focus.move}"]:not(:disabled)`) || item?.querySelector('[data-move]:not(:disabled)');
      button?.focus();
    }
  }

  function photoItem(photo, i) {
    const caption = field({
      name: 'caption', label: 'Caption', optional: true,
      value: captions.get(photo.id) ?? photo.caption, attrs: { maxlength: 160 }
    });
    const text = caption.querySelector('input');
    const save = el('button', {
      class: 'btn btn--secondary btn--sm', type: 'button', hidden: !captions.has(photo.id),
      onClick: async () => {
        const value = text.value;
        setBusy(save, true);
        try {
          await call(`/api/operator/media/${photo.id}`, { method: 'PATCH', body: { caption: value } });
          captions.delete(photo.id);
          toast('Caption saved', { tone: 'success' });
          await reload();
        } catch (error) {
          setBusy(save, false);
          toast(error.message, { tone: 'danger' });
        }
      }
    }, 'Save caption');
    text.addEventListener('input', () => {
      if (text.value === photo.caption) captions.delete(photo.id);
      else captions.set(photo.id, text.value);
      save.hidden = !captions.has(photo.id);
    });

    const move = (step, label) => el('button', {
      class: 'btn btn--secondary btn--sm', type: 'button', 'data-move': step,
      'aria-label': `${label}: photo ${i + 1}`, disabled: i + step < 0 || i + step >= photos.length,
      onClick: () => reorder(i, i + step, { id: photo.id, move: step })
    }, label);

    const image = el('img', {
      src: photo.url, alt: photo.caption || `Photo ${i + 1}`, draggable: 'true', loading: 'lazy',
      onDragstart: event => {
        event.dataTransfer.setData(DRAG_TYPE, String(photo.id));
        event.dataTransfer.effectAllowed = 'move';
      }
    });

    return el('li', {
      class: 'gallery__item', 'data-id': photo.id,
      onDragover: event => {
        if (event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault();
      },
      onDrop: event => {
        const id = Number(event.dataTransfer.getData(DRAG_TYPE));
        const from = photos.findIndex(p => p.id === id);
        if (from < 0) return;
        event.preventDefault();
        reorder(from, i);
      }
    },
    image,
    photo.is_cover && el('p', { class: 'portal-cover' }, el('span', { class: 'badge badge--featured' }, 'Cover photo')),
    el('div', { class: 'portal-caption' }, caption, save),
    el('div', { class: 'gallery__actions' },
      !photo.is_cover && el('button', {
        class: 'btn btn--secondary btn--sm', type: 'button',
        onClick: event => change(event.currentTarget,
          () => call(`/api/operator/media/${photo.id}`, { method: 'PATCH', body: { is_cover: true } }), 'Cover photo changed')
      }, 'Make cover'),
      move(-1, 'Move up'),
      move(1, 'Move down'),
      el('button', {
        class: 'btn btn--quiet btn--sm', type: 'button',
        onClick: async event => {
          const button = event.currentTarget;
          if (!await confirmDialog({ title: 'Delete this photo?', message: 'This cannot be undone.', confirmText: 'Delete photo', danger: true })) return;
          captions.delete(photo.id);
          await change(button, () => call(`/api/operator/media/${photo.id}`, { method: 'DELETE' }), 'Photo deleted');
        }
      }, 'Delete')));
  }

  function draw() {
    count.textContent = `${photos.length} of ${limit} photos added.`;
    gallery.replaceChildren(photos.length
      ? el('ul', { class: 'gallery gallery--manage' }, photos.map(photoItem))
      : el('p', { class: 'muted' }, 'No photos yet.'));
  }

  input.addEventListener('change', () => {
    const files = [...input.files];
    input.value = '';
    add(files);
  });
  drop.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    drop.classList.add('portal-drop--over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('portal-drop--over'));
  drop.addEventListener('drop', event => {
    event.preventDefault();
    drop.classList.remove('portal-drop--over');
    add([...event.dataTransfer.files]);
  });

  draw();
  return root;
}
