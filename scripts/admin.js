// Creates an administrator, or resets an existing administrator's password.
// Usage: ADMIN_PHONE=01XXXXXXXXX ADMIN_PASSWORD='...' npm run admin
import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db/index.js';
import { hashPasswordSync } from '../src/auth/password.js';
import { destroyUserSessions } from '../src/auth/session.js';
import { normalizePhone } from '../src/util.js';

const config = loadConfig();
const phone = normalizePhone(config.adminPhone);
if (!phone || config.adminPassword.length < 8) {
  console.error('Set ADMIN_PHONE to a mobile number and ADMIN_PASSWORD to at least 8 characters.');
  process.exit(1);
}
const db = openDatabase(config);
const existing = db.prepare('SELECT id,role FROM users WHERE phone=?').get(phone);
const now = Date.now();
if (existing && existing.role !== 'admin') {
  console.error('That number belongs to a non-admin account.');
  process.exitCode = 1;
} else if (existing) {
  db.prepare("UPDATE users SET password_hash=?,status='active',must_change_password=0,updated_at=? WHERE id=?")
    .run(hashPasswordSync(config.adminPassword), now, existing.id);
  destroyUserSessions(db, existing.id);
  console.log('Administrator password reset.');
} else {
  db.prepare(`INSERT INTO users (name,phone,password_hash,role,created_at,updated_at)
    VALUES ('Administrator',?,?,'admin',?,?)`).run(phone, hashPasswordSync(config.adminPassword), now, now);
  console.log('Administrator created.');
}
db.close();
