import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openDatabase } from '../db/index.js';
import { createStorage, KEY_PATTERN } from '../storage/index.js';
import { createLimiter } from '../auth/ratelimit.js';
import { ensureAdmin } from '../auth/admin.js';
import { userFromRequest } from '../auth/session.js';
import { seedDemo } from '../db/seed.js';
import { registerRoutes } from '../routes/index.js';
import { errorPage } from '../views/error.js';
import { createRouter } from './router.js';
import { HttpError } from './errors.js';
import { today } from '../util.js';

const MIME = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8'
};

function securityHeaders(config) {
  const images = ["'self'", 'data:', 'blob:'];
  if (config.s3) images.push(new URL(config.s3.publicUrl).origin);
  return {
    'content-security-policy': [
      "default-src 'self'", "script-src 'self'",
      "style-src 'self' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
      `img-src ${images.join(' ')}`, "connect-src 'self'", "object-src 'none'",
      "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"
    ].join('; '),
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'DENY',
    ...(config.isProduction ? { 'strict-transport-security': 'max-age=15552000' } : {})
  };
}

// An oversized body is read and thrown away up to this size, so the client can finish
// sending and receive the 413 instead of a reset connection.
const DRAIN_LIMIT = 16 * 1024 * 1024;

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const tooBig = () => new HttpError(413, 'Request is too large');
    const declared = Number(req.headers['content-length']);
    if (declared > DRAIN_LIMIT) return reject(tooBig());
    const chunks = [];
    let size = 0;
    let over = declared > limit;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) over = true;
      if (over) chunks.length = 0;
      else chunks.push(chunk);
      if (size > DRAIN_LIMIT) {
        req.pause();
        reject(tooBig());
      }
    });
    req.on('end', () => (over ? reject(tooBig()) : resolve(Buffer.concat(chunks))));
    req.on('error', reject);
  });
}

function sendFile(req, res, file, cache) {
  let stat;
  try { stat = fs.statSync(file); } catch { return false; }
  if (!stat.isFile()) return false;
  res.writeHead(200, {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream',
    'content-length': stat.size,
    'cache-control': cache
  });
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  return true;
}

function createContext(app, req, res, url, params) {
  let user;
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  // A body can arrive long after the headers. An account signed out, reset or suspended meanwhile must not act.
  const body = async limit => {
    const buffer = await readBody(req, limit);
    if (user && !userFromRequest(app.db, req)) throw new HttpError(401, 'Sign in to continue');
    return buffer;
  };
  const ctx = {
    app, req, res, url, params,
    db: app.db, config: app.config, storage: app.storage, limiter: app.limiter,
    query: url.searchParams,
    /**
     * Client address. Render serves through Cloudflare, which sets CF-Connecting-IP itself and
     * overwrites whatever a client sent. The forwarded list is only a fallback: its last entry may
     * be a shared proxy, and its first is chosen by the client.
     */
    ip: (app.config.isProduction && (req.headers['cf-connecting-ip'] || forwarded.at(-1))) || req.socket.remoteAddress || '',
    baseUrl: app.config.publicBaseUrl || `${app.config.isProduction ? 'https' : 'http'}://${req.headers.host}`,
    get user() {
      if (user === undefined) user = userFromRequest(app.db, req);
      return user;
    },
    /** Anonymous per-day visitor identifier for view and contact counts. No address is stored. */
    visitorHash() {
      return crypto.createHmac('sha256', app.config.sessionSecret)
        .update(`${today()}|${ctx.ip}|${req.headers['user-agent'] || ''}`).digest('hex').slice(0, 32);
    },
    /** Throws 401/403 unless the signed-in user has one of the roles. */
    requireRole(...roles) {
      if (!ctx.user) throw new HttpError(401, 'Sign in to continue');
      if (!roles.includes(ctx.user.role)) throw new HttpError(403, 'You do not have access to this');
      if (ctx.user.must_change_password) {
        throw new HttpError(403, 'Change your temporary password first', { code: 'password_change_required' });
      }
      return ctx.user;
    },
    async json(limit = 64 * 1024) {
      const buffer = await body(limit);
      if (!buffer.length) return {};
      if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
        throw new HttpError(415, 'Send JSON');
      }
      let value;
      try { value = JSON.parse(buffer.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Invalid JSON');
      return value;
    },
    raw: body,
    send(status, data, headers = {}) {
      const body = status === 204 ? '' : JSON.stringify(data);
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
      res.end(body);
    },
    html(status, markup, headers = {}) {
      res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers });
      res.end(req.method === 'HEAD' ? '' : String(markup));
    },
    text(status, content, type = 'text/plain; charset=utf-8', headers = {}) {
      res.writeHead(status, { 'content-type': type, ...headers });
      res.end(req.method === 'HEAD' ? '' : content);
    },
    redirect(location, status = 302, headers = {}) {
      res.writeHead(status, { location, ...headers });
      res.end();
    }
  };
  return ctx;
}

async function handle(app, router, req, res) {
  for (const [name, value] of Object.entries(app.headers)) res.setHeader(name, value);
  let url;
  try {
    url = new URL(req.url.replace(/^\/+/, '/'), 'http://localhost');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.headers.origin;
      const crossSite = req.headers['sec-fetch-site'] === 'cross-site';
      if (crossSite || (origin && (!URL.canParse(origin) || new URL(origin).host !== req.headers.host))) {
        throw new HttpError(403, 'Cross-origin request rejected');
      }
    }
    const found = router.match(req.method, url.pathname);
    if (found) return await found.handler(createContext(app, req, res, url, found.params));

    if (req.method === 'GET' || req.method === 'HEAD') {
      if (url.pathname.startsWith('/media/') && app.storage.type === 'local') {
        const key = url.pathname.slice('/media/'.length);
        if (KEY_PATTERN.test(key) && sendFile(req, res, app.storage.path(key), 'public, max-age=31536000, immutable')) return;
      } else if (/^\/(css|js|img)\//.test(url.pathname)) {
        const file = path.resolve(app.config.publicDir, '.' + url.pathname);
        if (file.startsWith(app.config.publicDir + path.sep) && sendFile(req, res, file, 'public, max-age=300')) return;
      }
    }
    throw new HttpError(404, 'Not found');
  } catch (error) {
    let status = error.status;
    let message = error.message;
    if (!status && String(error.errstr || error.code || error.message).includes('constraint failed')) {
      status = 409;
      message = 'That value conflicts with an existing record';
    }
    if (!status) {
      console.error(error);
      status = 500;
      message = 'Unexpected server error';
    }
    if (res.headersSent) return res.destroy();
    const headers = status === 413 ? { connection: 'close' } : {};
    if (!url || url.pathname.startsWith('/api/')) {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
      return res.end(JSON.stringify({ error: message, fields: error.fields, code: error.code }));
    }
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers });
    res.end(String(errorPage(status, message)));
  }
}

/** Builds the application without listening, so tests can run it in-process. */
export function createApp(config) {
  const db = openDatabase(config);
  ensureAdmin(db, config);
  if (config.seedDemo) seedDemo(db);
  const app = { db, config, storage: createStorage(config), limiter: createLimiter(), headers: securityHeaders(config) };
  const router = createRouter();
  registerRoutes(router);
  const server = http.createServer((req, res) => { handle(app, router, req, res).catch(error => { console.error(error); res.destroy(); }); });
  app.server = server;
  app.close = () => new Promise(resolve => {
    const finish = () => { db.close(); resolve(); };
    if (!server.listening) return finish();
    server.close(finish);
    server.closeAllConnections();
  });
  return app;
}
