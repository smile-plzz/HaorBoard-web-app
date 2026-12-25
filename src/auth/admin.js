import { hashPasswordSync } from './password.js';
import { normalizePhone } from '../util.js';

/** Creates the first administrator from ADMIN_PHONE and ADMIN_PASSWORD. Never overwrites one. */
export function ensureAdmin(db, { adminPhone, adminPassword }, warn = console.warn) {
  if (db.prepare("SELECT 1 FROM users WHERE role='admin' LIMIT 1").get()) return;
  const phone = normalizePhone(adminPhone);
  if (!phone || adminPassword.length < 8) {
    warn('No administrator account yet. Set ADMIN_PHONE (a mobile number) and ADMIN_PASSWORD (8+ characters), then restart.');
    return;
  }
  if (db.prepare('SELECT 1 FROM users WHERE phone=?').get(phone)) {
    warn('ADMIN_PHONE already belongs to a non-admin account. Use a different number.');
    return;
  }
  const now = Date.now();
  db.prepare(`INSERT INTO users (name,phone,password_hash,role,created_at,updated_at)
    VALUES ('Administrator',?,?,'admin',?,?)`).run(phone, hashPasswordSync(adminPassword), now, now);
}
