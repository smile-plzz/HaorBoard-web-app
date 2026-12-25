// Administrator actions. Every change writes an admin_actions row in the same transaction.
import crypto from 'node:crypto';
import { HttpError } from '../http/errors.js';
import { transaction } from '../db/index.js';
import { hashPassword } from '../auth/password.js';
import { destroyUserSessions } from '../auth/session.js';
import { boatRecord } from './boats.js';
import { choice, integer, invalid, likePattern, pageNumber, text, validate } from './validation.js';

const PER_PAGE = 20;
const AUDIT_PER_PAGE = 30;
const STATUSES = ['draft', 'pending', 'published', 'rejected', 'suspended', 'archived'];
const notFound = () => new HttpError(404, 'Not found');

/** The administrator half of the listing state table, plus review and featuring marks. */
const DECISIONS = {
  approve: { from: ['pending'], set: now => ({ listing_status: 'published', approved_at: now, edited_after_review: 0, status_reason: '' }) },
  reject: { from: ['pending'], reason: true, set: () => ({ listing_status: 'rejected', approved_at: null, edited_after_review: 0 }) },
  suspend: { from: ['published', 'pending', 'draft', 'rejected', 'archived'], reason: true, set: () => ({ listing_status: 'suspended' }) },
  reinstate: { from: ['suspended'], set: () => ({ listing_status: 'draft', approved_at: null, edited_after_review: 0, status_reason: '' }) },
  mark_reviewed: { set: () => ({ edited_after_review: 0 }) },
  feature: { set: () => ({ featured: 1 }) },
  unfeature: { set: () => ({ featured: 0 }) }
};

const REASON = text(500, { multiline: true });
const SEEN = integer(0, Number.MAX_SAFE_INTEGER);
/** Decisions that vouch for the content, so they must be about the content as it is now. */
const VOUCHES = ['approve', 'mark_reviewed'];

function logAction(db, adminId, action, entityType, entityId, detail = '') {
  db.prepare('INSERT INTO admin_actions (admin_id,action,entity_type,entity_id,detail,created_at) VALUES (?,?,?,?,?,?)')
    .run(adminId, action, entityType, entityId, detail, Date.now());
}

function paged(db, { select, from, where = [], values = [], order, page, perPage }) {
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT count(*) AS n ${from} ${clause}`).get(...values).n;
  const items = db.prepare(`SELECT ${select} ${from} ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...values, perPage, (page - 1) * perPage).map(row => ({ ...row }));
  return { items, total, page, pages: Math.max(1, Math.ceil(total / perPage)) };
}

export function adminOverview(db, now = Date.now()) {
  return { ...db.prepare(`SELECT
    (SELECT count(*) FROM boats WHERE listing_status='pending') AS pending,
    (SELECT count(*) FROM boats WHERE listing_status='published') AS published,
    (SELECT count(*) FROM boats WHERE listing_status='suspended') AS suspended,
    (SELECT count(*) FROM boats WHERE edited_after_review=1) AS edited,
    (SELECT count(*) FROM users WHERE role='operator') AS operators,
    (SELECT count(*) FROM users) AS users,
    (SELECT count(*) FROM users WHERE role='operator' AND created_at>?) AS new_operators_7d`)
    .get(now - 7 * 86400000) };
}

export function adminListings(db, query) {
  const where = [];
  const values = [];
  if (STATUSES.includes(query.get('status'))) {
    where.push('b.listing_status=?');
    values.push(query.get('status'));
  }
  if (query.get('edited') === '1') where.push('b.edited_after_review=1');
  const q = (query.get('q') || '').trim().slice(0, 80);
  if (q) {
    const columns = ['b.name', 'b.slug', 'o.business_name'];
    where.push(`(${columns.map(column => `${column} LIKE ? ESCAPE '\\'`).join(' OR ')})`);
    values.push(...columns.map(() => likePattern(q)));
  }
  const result = paged(db, {
    select: `b.id,b.slug,b.name,b.listing_status,b.status_reason,b.edited_after_review,b.featured,b.is_demo,
      b.operator_id,o.business_name AS operator_name,o.user_id,b.updated_at,b.submitted_at`,
    from: 'FROM boats b JOIN operators o ON o.id=b.operator_id',
    where, values,
    order: `(b.listing_status='pending') DESC, b.updated_at DESC, b.id DESC`,
    page: pageNumber(query.get('page')),
    perPage: PER_PAGE
  });
  for (const item of result.items) {
    for (const name of ['edited_after_review', 'featured', 'is_demo']) item[name] = Boolean(item[name]);
  }
  return result;
}

export function adminListing(app, boatId) {
  const record = boatRecord(app, boatId);
  const operator = app.db.prepare(`SELECT o.id,o.user_id,o.business_name,o.description,o.contact_phone,o.whatsapp,
    o.email,o.address,o.operating_location,o.is_demo,u.name,u.phone,u.status
    FROM boats b JOIN operators o ON o.id=b.operator_id LEFT JOIN users u ON u.id=o.user_id WHERE b.id=?`).get(boatId);
  return { ...record, operator: { ...operator, is_demo: Boolean(operator.is_demo) } };
}

export function decide(db, adminId, boatId, body) {
  const { action } = validate(body, { action: choice(Object.keys(DECISIONS), { required: true }) });
  const { reason, seen_updated_at: seen } = validate(body, { reason: REASON, seen_updated_at: SEEN });
  const decision = DECISIONS[action];
  return transaction(db, () => {
    const boat = db.prepare('SELECT listing_status,updated_at FROM boats WHERE id=?').get(boatId);
    if (!boat) throw notFound();
    if (decision.from && !decision.from.includes(boat.listing_status)) {
      throw new HttpError(409, `A ${boat.listing_status} listing cannot be given that decision`,
        { code: 'invalid_transition' });
    }
    if (decision.reason && !reason) throw invalid({ reason: 'Give a reason the operator can act on' });
    if (seen !== null && seen !== boat.updated_at && VOUCHES.includes(action)) {
      throw new HttpError(409, 'The operator changed this listing while you were reading it. Check it again.',
        { code: 'listing_changed' });
    }
    const now = Date.now();
    const values = decision.set(now);
    if (decision.reason) values.status_reason = reason;
    if (values.listing_status) values.updated_at = now;
    // Column names come from DECISIONS above.
    db.prepare(`UPDATE boats SET ${Object.keys(values).map(name => `${name}=?`).join(',')} WHERE id=?`)
      .run(...Object.values(values), boatId);
    logAction(db, adminId, action, 'listing', boatId, reason);
    return { id: boatId, listing_status: values.listing_status ?? boat.listing_status };
  });
}

/** The operator directory. */
export function adminUsers(db, query) {
  const where = [`u.role='operator'`];
  const values = [];
  const q = (query.get('q') || '').trim().slice(0, 80);
  if (q) {
    const columns = ['u.name', 'u.phone', 'u.email', 'o.business_name'];
    where.push(`(${columns.map(column => `${column} LIKE ? ESCAPE '\\'`).join(' OR ')})`);
    values.push(...columns.map(() => likePattern(q)));
  }
  return paged(db, {
    select: `u.id,u.name,u.phone,u.email,u.role,u.status,u.created_at,o.business_name,o.operating_location,o.address,
      (SELECT count(*) FROM boats b WHERE b.operator_id=o.id) AS boats`,
    from: 'FROM users u LEFT JOIN operators o ON o.user_id=u.id',
    where, values,
    order: 'u.created_at DESC, u.id DESC',
    page: pageNumber(query.get('page')),
    perPage: PER_PAGE
  });
}

/** Administrators cannot lock out or take over themselves or each other. */
function manageableUser(db, adminId, userId) {
  const user = db.prepare('SELECT id,role,status FROM users WHERE id=?').get(userId);
  if (!user) throw notFound();
  if (user.id === adminId || user.role === 'admin') {
    throw new HttpError(403, 'Administrator accounts cannot be changed here');
  }
  return user;
}

export function setUserStatus(db, adminId, userId, body) {
  const { status } = validate(body, { status: choice(['active', 'suspended'], { required: true }) });
  const { reason } = validate(body, { reason: REASON });
  return transaction(db, () => {
    manageableUser(db, adminId, userId);
    db.prepare('UPDATE users SET status=?,updated_at=? WHERE id=?').run(status, Date.now(), userId);
    if (status === 'suspended') destroyUserSessions(db, userId);
    logAction(db, adminId, status === 'suspended' ? 'suspend_user' : 'reactivate_user', 'user', userId, reason);
    return { id: userId, status };
  });
}

// No look-alike characters, because the password is read out or retyped.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

export async function resetPassword(db, adminId, userId) {
  manageableUser(db, adminId, userId);
  const temporary = Array.from({ length: 12 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  const hash = await hashPassword(temporary);
  transaction(db, () => {
    manageableUser(db, adminId, userId);
    db.prepare('UPDATE users SET password_hash=?,must_change_password=1,updated_at=? WHERE id=?')
      .run(hash, Date.now(), userId);
    destroyUserSessions(db, userId);
    logAction(db, adminId, 'reset_password', 'user', userId);
  });
  return { temporary_password: temporary };
}

export function auditLog(db, query) {
  return paged(db, {
    select: 'a.id,a.action,a.entity_type,a.entity_id,a.detail,a.created_at,u.name AS admin_name',
    from: 'FROM admin_actions a LEFT JOIN users u ON u.id=a.admin_id',
    order: 'a.id DESC',
    page: pageNumber(query.get('page')),
    perPage: AUDIT_PER_PAGE
  });
}
