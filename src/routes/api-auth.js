// Accounts API. See docs/API.md.
import crypto from 'node:crypto';
import { HttpError } from '../http/errors.js';
import { transaction } from '../db/index.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import {
  clearedCookie, createSession, destroySession, destroyUserSessions, readSessionToken, sessionCookie
} from '../auth/session.js';
import { normalizePhone } from '../util.js';
import { conflict, emailTaken, profileView, userView } from '../domain/accounts.js';
import { email, invalid, password, phone, text, validate } from '../domain/validation.js';

const MINUTE = 60000;
const tooMany = () => new HttpError(429, 'Too many attempts. Wait a few minutes and try again.');

const REGISTRATION = {
  name: text(80, { required: true, min: 2 }),
  business_name: text(100),
  phone: phone({ required: true }),
  whatsapp: phone(),
  email: email(),
  address: text(300, { required: true }),
  operating_location: text(120, { required: true }),
  password: password()
};

// Checked when no account has the number, so both cases take the same time.
let unknownHash;
const decoyHash = () => (unknownHash ??= hashPassword(crypto.randomBytes(16).toString('hex')));

/** Starts a fresh session and returns the headers that carry it. */
function signIn(ctx, userId) {
  destroySession(ctx.db, readSessionToken(ctx.req));
  return { 'set-cookie': sessionCookie(createSession(ctx.db, userId), ctx.config.isProduction) };
}

const account = (db, user) => ({ user: userView(user), operator: profileView(db, user.id) });
const userById = (db, id) => db.prepare('SELECT * FROM users WHERE id=?').get(id);

export function register(router) {
  router.post('/api/auth/register', async ctx => {
    const input = validate(await ctx.json(), REGISTRATION);
    if (!ctx.limiter.hit(`register:ip:${ctx.ip}`, 10, 60 * MINUTE)) throw tooMany();
    const { db } = ctx;
    const checkFree = () => {
      if (db.prepare('SELECT 1 FROM users WHERE phone=?').get(input.phone)) {
        throw conflict({ phone: 'An account with this number already exists' });
      }
      if (emailTaken(db, input.email)) throw conflict({ email: 'This email is already in use' });
    };
    checkFree();
    const hash = await hashPassword(input.password);
    const userId = transaction(db, () => {
      checkFree();
      const now = Date.now();
      const id = Number(db.prepare(`INSERT INTO users (name,phone,email,password_hash,role,created_at,updated_at)
        VALUES (?,?,?,?,'operator',?,?)`).run(input.name, input.phone, input.email || null, hash, now, now).lastInsertRowid);
      db.prepare(`INSERT INTO operators (user_id,business_name,contact_phone,whatsapp,email,address,operating_location,
        created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)`).run(id, input.business_name || input.name, input.phone,
        input.whatsapp, input.email, input.address, input.operating_location, now, now);
      return id;
    });
    ctx.send(201, account(db, userById(db, userId)), signIn(ctx, userId));
  });

  router.post('/api/auth/login', async ctx => {
    const body = await ctx.json();
    const number = normalizePhone(body.phone);
    const given = typeof body.password === 'string' ? body.password : '';
    if (!number || !given) {
      throw invalid({
        ...(number ? {} : { phone: 'Enter a valid mobile number' }),
        ...(given ? {} : { password: 'Required' })
      });
    }
    // The address is checked first, so a blocked address cannot keep filling a number's allowance.
    if (!ctx.limiter.hit(`login:ip:${ctx.ip}`, 30, 15 * MINUTE)
      || !ctx.limiter.hit(`login:phone:${number}`, 10, 15 * MINUTE)) throw tooMany();

    const user = ctx.db.prepare('SELECT * FROM users WHERE phone=?').get(number);
    const correct = given.length <= 200 && await verifyPassword(given, user?.password_hash ?? await decoyHash());
    if (!user || !correct) throw new HttpError(401, 'Phone number or password is wrong');
    // Checking a password takes a moment; a reset or suspension may have happened meanwhile.
    const latest = userById(ctx.db, user.id);
    if (latest.password_hash !== user.password_hash) throw new HttpError(401, 'Phone number or password is wrong');
    if (latest.status !== 'active') throw new HttpError(403, 'This account is suspended');
    ctx.send(200, account(ctx.db, latest), signIn(ctx, latest.id));
  });

  router.post('/api/auth/logout', ctx => {
    destroySession(ctx.db, readSessionToken(ctx.req));
    ctx.send(204, null, { 'set-cookie': clearedCookie(ctx.config.isProduction) });
  });

  router.get('/api/auth/me', ctx => {
    ctx.send(200, ctx.user ? account(ctx.db, ctx.user) : { user: null, operator: null });
  });

  // Not requireRole: this is the one thing an account with a temporary password may do.
  router.post('/api/auth/password', async ctx => {
    if (!ctx.user) throw new HttpError(401, 'Sign in to continue');
    const userId = ctx.user.id;
    const body = await ctx.json();
    const { new_password: next } = validate(body, { new_password: password() });
    const current = typeof body.current_password === 'string' ? body.current_password : '';
    if (!current) throw invalid({ current_password: 'Required' });
    if (!ctx.limiter.hit(`password:${userId}`, 10, 15 * MINUTE)) throw tooMany();

    const stored = userById(ctx.db, userId).password_hash;
    if (current.length > 200 || !await verifyPassword(current, stored)) {
      throw invalid({ current_password: 'That is not your current password' });
    }
    if (next === current) throw invalid({ new_password: 'Choose a different password' });
    const hash = await hashPassword(next);
    // Matching the old hash means a reset made while we were hashing is never overwritten.
    const { changes } = ctx.db.prepare(`UPDATE users SET password_hash=?,must_change_password=0,updated_at=?
      WHERE id=? AND password_hash=?`).run(hash, Date.now(), userId, stored);
    if (!changes) throw new HttpError(401, 'Your password was changed elsewhere. Sign in again.');
    destroyUserSessions(ctx.db, userId);
    ctx.send(204, null, signIn(ctx, userId));
  });
}
