// How accounts and operator profiles are shown, plus self-registration and profile changes.
import { HttpError } from '../http/errors.js';
import { transaction } from '../db/index.js';
import { email, invalid, phone, text, validate } from './validation.js';

// Profile fields travellers can see on a listing. Changing one is a change to every listing.
const PUBLIC_FIELDS = ['business_name', 'description', 'contact_phone', 'whatsapp', 'operating_location'];

export const PROFILE_RULES = {
  name: text(80, { required: true, min: 2 }),
  business_name: text(100, { required: true }),
  description: text(2000, { multiline: true }),
  contact_phone: phone(),
  whatsapp: phone(),
  email: email(),
  address: text(300, { required: true }),
  operating_location: text(120, { required: true })
};

export function userView(user) {
  const { id, name, phone: number, email: address, role } = user;
  return { id, name, phone: number, email: address, role, must_change_password: Boolean(user.must_change_password) };
}

/** The signed-in operator's profile, or null for accounts without one. */
export function profileView(db, userId) {
  const row = db.prepare(`SELECT o.id,u.name,o.business_name,o.description,o.contact_phone,o.whatsapp,o.email,
    o.address,o.operating_location FROM operators o JOIN users u ON u.id=o.user_id WHERE u.id=?`).get(userId);
  return row ? { ...row } : null;
}

export function emailTaken(db, address, exceptUserId = 0) {
  return Boolean(address && db.prepare('SELECT 1 FROM users WHERE email=? AND id<>?').get(address, exceptUserId));
}

export function conflict(fields) {
  return new HttpError(409, 'That account already exists', { fields });
}

/** PATCH of the operator profile. The name and email are also kept on the account. */
export function updateProfile(db, userId, body) {
  const values = validate(body, PROFILE_RULES, { partial: true });
  if (!Object.keys(values).length) return;
  const { name, ...columns } = values;
  transaction(db, () => {
    const now = Date.now();
    if (emailTaken(db, columns.email, userId)) throw conflict({ email: 'This email is already in use' });
    const before = db.prepare('SELECT * FROM operators WHERE user_id=?').get(userId);
    const after = { ...before, ...columns };
    const live = before && db.prepare(`SELECT 1 FROM boats WHERE operator_id=? AND listing_status IN ('pending','published')`)
      .get(before.id);
    if (live && !after.contact_phone && !after.whatsapp) {
      throw invalid({ contact_phone: 'Keep a phone or WhatsApp number while a listing is public or in review' });
    }
    if (before && PUBLIC_FIELDS.some(field => after[field] !== before[field])) {
      // Same rule as editing the listing itself: flag what was approved, and make a reviewer look again.
      db.prepare(`UPDATE boats SET updated_at=?,
        edited_after_review=CASE WHEN approved_at IS NULL THEN edited_after_review ELSE 1 END WHERE operator_id=?`)
        .run(now, before.id);
    }
    if (name !== undefined) db.prepare('UPDATE users SET name=?,updated_at=? WHERE id=?').run(name, now, userId);
    if (columns.email !== undefined) {
      db.prepare('UPDATE users SET email=?,updated_at=? WHERE id=?').run(columns.email || null, now, userId);
    }
    const names = Object.keys(columns);
    if (names.length) {
      // Column names are the keys of PROFILE_RULES, never request input.
      db.prepare(`UPDATE operators SET ${names.map(n => `${n}=?`).join(',')},updated_at=? WHERE user_id=?`)
        .run(...Object.values(columns), now, userId);
    }
  });
}
