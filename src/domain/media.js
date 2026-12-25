// Boat and room photographs. A row exists only when its file was stored.
import crypto from 'node:crypto';
import { HttpError } from '../http/errors.js';
import { transaction } from '../db/index.js';
import { flag, invalid, reference, text, validate } from './validation.js';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_BOAT_PHOTOS = 30;
export const MAX_ROOM_PHOTOS = 10;
/** All photos of one operator together, so one account cannot fill the disk. */
export const MAX_OPERATOR_BYTES = 100 * 1024 * 1024;

const startsWith = (buffer, bytes, at = 0) => bytes.every((byte, i) => buffer[at + i] === byte);
const ascii = value => [...value].map(c => c.charCodeAt(0));
const TYPES = new Map([
  ['image/jpeg', { ext: 'jpg', matches: b => startsWith(b, [0xff, 0xd8, 0xff]) }],
  ['image/png', { ext: 'png', matches: b => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }],
  ['image/webp', { ext: 'webp', matches: b => startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WEBP'), 8) }]
]);
const CAPTION = text(160);

/** Best effort: the rows are already gone, so a failure only leaves an unreferenced file behind. */
export async function deleteStored(storage, keys) {
  for (const key of keys) {
    try {
      await storage.delete(key);
    } catch (error) {
      console.error(`Could not delete stored photograph ${key}:`, error.message);
    }
  }
}

function checkRoom(db, boatId, roomId) {
  if (roomId !== null && !db.prepare('SELECT 1 FROM rooms WHERE id=? AND boat_id=?').get(roomId, boatId)) {
    throw invalid({ room_id: 'Choose a room on this boat' });
  }
}

function checkSpace(db, boatId, roomId) {
  const max = roomId === null ? MAX_BOAT_PHOTOS : MAX_ROOM_PHOTOS;
  const { n } = db.prepare('SELECT count(*) AS n FROM media WHERE boat_id=? AND room_id IS ?').get(boatId, roomId);
  if (n >= max) {
    throw new HttpError(409, `You can add at most ${max} photos ${roomId === null ? 'to a boat' : 'to a room'}`);
  }
}

function checkQuota(db, boatId, adding) {
  const { total } = db.prepare(`SELECT COALESCE(SUM(m.bytes),0) AS total FROM media m JOIN boats b ON b.id=m.boat_id
    WHERE b.operator_id=(SELECT operator_id FROM boats WHERE id=?)`).get(boatId);
  if (total + adding > MAX_OPERATOR_BYTES) {
    throw new HttpError(409, 'Your photo space is full. Delete some photos to add more.');
  }
}

/**
 * Stores one raw image. `read(limit)` returns the request body. Calls `save` for the database
 * changes that must happen together with the new row.
 */
export async function addPhoto(app, boatId, { req, query, read, save }) {
  const { db, storage } = app;
  const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const type = TYPES.get(mime);
  if (!type) throw new HttpError(415, 'Upload a JPEG, PNG or WebP image');
  const { room_id: roomId, caption } = validate(
    { room_id: query.get('room_id') ?? '', caption: query.get('caption') ?? '' },
    { room_id: reference(), caption: CAPTION });
  checkRoom(db, boatId, roomId);
  checkSpace(db, boatId, roomId);

  const buffer = await read(MAX_PHOTO_BYTES).catch(error => {
    throw error.status === 413 ? new HttpError(413, 'Photos must be 5 MB or smaller') : error;
  });
  if (!type.matches(buffer)) throw new HttpError(415, `The file is not a ${type.ext.toUpperCase()} image`);
  checkQuota(db, boatId, buffer.length);
  const key = `${crypto.randomBytes(16).toString('hex')}.${type.ext}`;
  try {
    await storage.put(key, buffer, mime);
  } catch (error) {
    console.error('Could not store a photograph:', error.message);
    await deleteStored(storage, [key]);
    throw new HttpError(502, 'The photo could not be stored. Try again.');
  }

  try {
    // The room, or the number of photos, may have changed while the file was being stored.
    const id = transaction(db, () => {
      checkRoom(db, boatId, roomId);
      checkSpace(db, boatId, roomId);
      checkQuota(db, boatId, buffer.length);
      const { next } = db.prepare(`SELECT COALESCE(MAX(sort_order),-1)+1 AS next FROM media
        WHERE boat_id=? AND room_id IS ?`).get(boatId, roomId);
      const row = db.prepare(`INSERT INTO media (boat_id,room_id,storage_key,content_type,bytes,caption,sort_order,created_at)
        VALUES (?,?,?,?,?,?,?,?)`).run(boatId, roomId, key, mime, buffer.length, caption, next, Date.now());
      save();
      return Number(row.lastInsertRowid);
    });
    return { id, url: storage.url(key) };
  } catch (error) {
    await deleteStored(storage, [key]);
    throw error;
  }
}

/** PATCH { caption?, is_cover? } for a photograph the caller already owns. */
export function updatePhoto(db, photo, body) {
  const values = validate(body, { caption: CAPTION, is_cover: flag(0) }, { partial: true });
  if (values.caption !== undefined) db.prepare('UPDATE media SET caption=? WHERE id=?').run(values.caption, photo.id);
  if (values.is_cover === 1) {
    db.prepare('UPDATE media SET is_cover = (id=?) WHERE boat_id=? AND room_id IS ?')
      .run(photo.id, photo.boat_id, photo.room_id);
  } else if (values.is_cover === 0) {
    db.prepare('UPDATE media SET is_cover=0 WHERE id=?').run(photo.id);
  }
  return Object.keys(values).length > 0;
}

/** PUT { ids, room_id }: the listed photographs first, in that order, then any others. */
export function reorderPhotos(db, boatId, body) {
  const { room_id: roomId } = validate(body, { room_id: reference() });
  const ids = body.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 || new Set(ids).size !== ids.length) {
    throw invalid({ ids: 'List each photo once' });
  }
  checkRoom(db, boatId, roomId);
  const current = db.prepare('SELECT id FROM media WHERE boat_id=? AND room_id IS ? ORDER BY sort_order,id')
    .all(boatId, roomId).map(row => row.id);
  if (ids.some(id => !current.includes(id))) throw invalid({ ids: 'Some photos are not in this gallery' });
  const update = db.prepare('UPDATE media SET sort_order=? WHERE id=?');
  [...ids, ...current.filter(id => !ids.includes(id))].forEach((id, order) => update.run(order, id));
}
