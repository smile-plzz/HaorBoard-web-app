import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ok, startApp } from './api-harness.test.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const filesIn = directory => readdirSync(path.join(ROOT, directory), { recursive: true })
  .filter(name => name.endsWith('.js')).map(name => path.join(ROOT, directory, name));
const SCRIPTS = [...filesIn('public/js/portal'), ...filesIn('public/js/admin')];
const WRONG_WORDS = /\bbook(ed|ing|ings)?\b|reserv|availab|checkout|payment|\bpay\b|revenue|verified/i;

let server;
before(async () => { server = await startApp(); });
after(() => server.close());

const page = (url, cookie = '') => fetch(server.base + url, { redirect: 'manual', headers: cookie ? { cookie } : {} });

async function document(url, cookie) {
  const res = await page(url, cookie);
  assert.equal(res.status, 200, `${url} returned ${res.status}`);
  return res.text();
}

function checkDocument(markup, url) {
  assert.match(markup, /<meta name="robots" content="noindex/, `${url} is not noindex`);
  assert.equal((markup.match(/<h1[\s>]/g) || []).length, 1, `${url} needs exactly one h1`);
  for (const [tag] of markup.matchAll(/<script\b[^>]*>/g)) assert.match(tag, /\ssrc="\/js\//, `inline script on ${url}`);
  assert.doesNotMatch(markup, /<style\b/i, `style block on ${url}`);
  for (const [tag] of markup.matchAll(/<[a-z][^>]*>/gi)) {
    assert.doesNotMatch(tag, /\sstyle=/i, `style attribute on ${url}: ${tag}`);
    assert.doesNotMatch(tag, /\son[a-z]+=/i, `event handler on ${url}: ${tag}`);
  }
}

/** Every local script and stylesheet a page asks for must exist. */
async function checkAssets(markup) {
  for (const [, asset] of markup.matchAll(/(?:src|href)="(\/(?:js|css)\/[^"]+)"/g)) {
    assert.equal((await page(asset)).status, 200, `${asset} is missing`);
  }
}

const location = async (url, cookie) => {
  const res = await page(url, cookie);
  assert.equal(res.status, 302, `${url} returned ${res.status}`);
  return res.headers.get('location');
};

test('register and sign-in pages render without inline code', async () => {
  for (const url of ['/register', '/login']) {
    const markup = await document(url);
    checkDocument(markup, url);
    await checkAssets(markup);
    assert.match(markup, /method="post"/, 'a password must never be sent in the address');
  }
  const register = await document('/register');
  for (const name of ['name', 'business_name', 'phone', 'same_whatsapp', 'whatsapp', 'email', 'address',
    'operating_location', 'password']) {
    assert.match(register, new RegExp(`name="${name}"`), `register form lacks ${name}`);
  }
  assert.match(register, /WhatsApp is the same as my mobile/);
});

test('signed-out visitors are sent to sign in', async () => {
  assert.equal(await location('/operator'), '/login?next=%2Foperator');
  assert.equal(await location('/admin'), '/login?next=%2Fadmin');
});

test('each role reaches its own area', async () => {
  const operator = await server.operator();
  const admin = await server.admin();

  const portal = await document('/operator', operator.cookie);
  checkDocument(portal, '/operator');
  await checkAssets(portal);
  assert.match(portal, /id="portal-view"/);
  assert.equal(await location('/admin', operator.cookie), '/operator');
  assert.equal(await location('/login', operator.cookie), '/operator');
  assert.equal(await location('/register', operator.cookie), '/operator');

  const dashboard = await document('/admin', admin.cookie);
  checkDocument(dashboard, '/admin');
  await checkAssets(dashboard);
  assert.equal(await location('/operator', admin.cookie), '/admin');
  assert.equal(await location('/login', admin.cookie), '/admin');
  assert.equal(await location('/register', admin.cookie), '/admin');
});

test('a temporary password has to be changed before anything else', async () => {
  const operator = await server.operator();
  const admin = await server.admin();
  const { temporary_password: temporary } = await ok(admin.post(`/api/admin/users/${operator.userId}/reset-password`, {}));
  server.resetLimits();
  const again = server.client();
  await ok(again.post('/api/auth/login', { phone: operator.phone, password: temporary }));

  assert.equal(await location('/operator', again.cookie), '/login');
  assert.equal(await location('/admin', again.cookie), '/login');
  assert.equal(await location('/register', again.cookie), '/login');
  const markup = await document('/login', again.cookie);
  checkDocument(markup, '/login (password)');
  assert.match(markup, /id="password-form"[^>]*data-role="operator"/);
  assert.match(markup, /name="new_password"/);
});

test('names typed by a user are escaped in page markup', async () => {
  const operator = await server.operator({ name: '<img src=x onerror=alert(1)>' });
  const markup = await document('/operator', operator.cookie);
  assert.doesNotMatch(markup, /<img src=x/);
});

/** Names a browser module exports. `node --check` does not notice a missing one. */
function exportsOf(source) {
  const names = [...source.matchAll(/^export (?:async )?(?:function|const|let|class) ([\w$]+)/gm)].map(match => match[1]);
  for (const [, list] of source.matchAll(/^export \{([^}]*)\}/gm)) {
    names.push(...list.split(',').map(item => item.trim().split(/\s+as\s+/).at(-1)));
  }
  return new Set(names);
}

test('every portal script parses', () => {
  assert.ok(SCRIPTS.length > 10);
  for (const file of SCRIPTS) execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
});

test('every portal import names something the other file exports', () => {
  for (const file of SCRIPTS) {
    for (const [, list, target] of readFileSync(file, 'utf8').matchAll(/import \{([^}]*)\} from '(\/js\/[^']+)'/g)) {
      const found = exportsOf(readFileSync(path.join(ROOT, 'public', target), 'utf8'));
      for (const name of list.split(',').map(item => item.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        assert.ok(found.has(name), `${path.relative(ROOT, file)} imports ${name}, which ${target} does not export`);
      }
    }
  }
});

test('portal code never builds HTML from strings', () => {
  for (const file of SCRIPTS) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, file);
  }
});

test('wording stays with discovery and contact', () => {
  const files = [...SCRIPTS, ...['auth.js', 'portal.js', 'admin.js'].map(name => path.join(ROOT, 'src/views/pages', name))];
  for (const file of files) {
    const found = readFileSync(file, 'utf8').match(WRONG_WORDS);
    assert.equal(found, null, `${path.relative(ROOT, file)} says "${found?.[0]}"`);
  }
});
