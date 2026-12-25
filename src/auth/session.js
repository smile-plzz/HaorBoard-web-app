import crypto from 'node:crypto';

export const SESSION_COOKIE = 'hb_session';
const LIFETIME_MS = 7 * 86400000;
const digest = token => crypto.createHash('sha256').update(token).digest('hex');

export function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('INSERT INTO sessions (token_hash,user_id,created_at,expires_at) VALUES (?,?,?,?)')
    .run(digest(token), userId, now, now + LIFETIME_MS);
  return token;
}

export function readSessionToken(req) {
  const pair = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(SESSION_COOKIE + '='));
  return pair ? pair.slice(SESSION_COOKIE.length + 1) : '';
}

/** The signed-in, non-suspended user for this request, without the password hash. */
export function userFromRequest(db, req) {
  const token = readSessionToken(req);
  if (!token) return null;
  return db.prepare(`SELECT u.id,u.name,u.phone,u.email,u.role,u.status,u.must_change_password
    FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'`).get(digest(token), Date.now()) || null;
}

export function destroySession(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(token));
}

export function destroyUserSessions(db, userId) {
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);
}

export function sessionCookie(token, secure) {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${LIFETIME_MS / 1000}${secure ? '; Secure' : ''}`;
}

export function clearedCookie(secure) {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;
}
