// View and contact counts. Visitors are identified only by a keyed hash that changes daily.
import { today } from '../util.js';

const DAY_MS = 86400000;

/** Counts at most one view per visitor per day for each boat. */
export function recordView(db, boatId, visitorHash) {
  db.prepare('INSERT OR IGNORE INTO listing_views (boat_id,day,visitor_hash,created_at) VALUES (?,?,?,?)')
    .run(boatId, today(), visitorHash, Date.now());
}

/** A tap on "call" or "WhatsApp". It says nothing about whether a call or a trip happened. */
export function recordContact(db, boatId, type, visitorHash) {
  db.prepare('INSERT INTO contact_events (boat_id,type,visitor_hash,created_at) VALUES (?,?,?,?)')
    .run(boatId, type, visitorHash, Date.now());
}

/** Totals over the last 30 days across one operator's boats. */
export function operatorActivity(db, operatorId, now = Date.now()) {
  const views = db.prepare(`SELECT count(*) AS n FROM listing_views v JOIN boats b ON b.id=v.boat_id
    WHERE b.operator_id=? AND v.day>=?`).get(operatorId, today(new Date(now - 29 * DAY_MS))).n;
  const contacts = db.prepare(`SELECT count(*) AS n FROM contact_events e JOIN boats b ON b.id=e.boat_id
    WHERE b.operator_id=? AND e.type=? AND e.created_at>?`);
  const since = now - 30 * DAY_MS;
  return {
    views_30d: views,
    call_clicks_30d: contacts.get(operatorId, 'call', since).n,
    whatsapp_clicks_30d: contacts.get(operatorId, 'whatsapp', since).n
  };
}
