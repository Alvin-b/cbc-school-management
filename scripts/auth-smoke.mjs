/**
 * Local auth smoke test against the built worker, running in workerd via Miniflare.
 * Uses an isolated in-memory D1 so it never touches the deployed database.
 *
 *   node scripts/auth-smoke.mjs
 */
import { Miniflare } from 'miniflare';
import { readFileSync, readFile } from 'node:fs';
import { webcrypto } from 'node:crypto';
import path from 'node:path';

const ORIGIN = 'http://127.0.0.1:8787';
const DIST = path.resolve('dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

/** Models the Workers static-asset layer: 404 for anything missing, no SPA rewrite. */
const assetsBinding = async (request) => {
  const { pathname } = new URL(request.url);
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(DIST, rel);
  if (!file.startsWith(DIST)) return new Response('Not found', { status: 404 });
  try {
    const data = await new Promise((resolve, reject) =>
      readFile(file, (err, buf) => (err ? reject(err) : resolve(buf))),
    );
    return new Response(data, { headers: { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
};

const mf = new Miniflare({
  modules: true,
  scriptPath: 'dist-worker/index.js',
  compatibilityDate: '2025-06-01',
  compatibilityFlags: ['nodejs_compat'],
  serviceBindings: { ASSETS: assetsBinding },
  d1Databases: { DB: 'auth-smoke' },
  bindings: {
    APP_ORIGIN: ORIGIN,
    FREEBUFF_CLIENT_ID: 'test-client-id',
    FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
  },
});

const results = [];
const check = (label, ok, detail = '') => {
  results.push({ label, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};

try {
  const db = await mf.getD1Database('DB');
  // Strip SQL comments (leading and inline) so each statement can run on its own.
  const schema = readFileSync('worker/schema.sql', 'utf8')
    .split('\n')
    .map((line) => line.replace(/--.*$/, ''))
    .join('\n');
  const statements = schema
    .split(';')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => /^(CREATE|INSERT|DROP|ALTER|UPDATE|DELETE|PRAGMA)\b/i.test(s));
  for (const stmt of statements) {
    await db.exec(stmt);
  }

  // Seed one school and one teacher with a known password.
  const salt = Buffer.from(webcrypto.getRandomValues(new Uint8Array(16))).toString('hex');
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode('Passw0rd!23'), 'PBKDF2', false, ['deriveBits']);
  const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', salt: Buffer.from(salt, 'hex'), iterations: 60000, hash: 'SHA-256' }, key, 256);
  const hash = Buffer.from(bits).toString('hex');
  const seed = [
    `INSERT INTO tenants (id, name, owner_sub, plan) VALUES ('ten_smoke','Smoke School','sub_smoke','standard')`,
    `INSERT INTO staff (id, tenant_id, name, username, password_hash, salt, must_change_login, active) VALUES ('stf_smoke','ten_smoke','Smoke Teacher','smoke.teacher','${hash}','${salt}',0,1)`,
    `INSERT INTO staff_classes (staff_id, tenant_id, stream) VALUES ('stf_smoke','ten_smoke','Grade 1 Alpha')`,
    `INSERT INTO staff_services (staff_id, tenant_id, service) VALUES ('stf_smoke','ten_smoke','dashboard')`,
    `INSERT INTO staff_services (staff_id, tenant_id, service) VALUES ('stf_smoke','ten_smoke','learners')`,
  ];
  for (const stmt of seed) await db.exec(stmt);

  // 1. Signed out session
  let res = await mf.dispatchFetch(`${ORIGIN}/api/session`);
  let body = await res.json();
  check('GET /api/session signed out', res.status === 200 && body.authenticated === false, `status ${res.status}`);

  // 2. Sign-in route must be served by the worker (303 to the provider), not the SPA shell
  res = await mf.dispatchFetch(`${ORIGIN}/auth/freebuff/signin?returnTo=%2F`, { redirect: 'manual' });
  const loc = res.headers.get('location') || '';
  check('GET /auth/freebuff/signin redirects to provider', res.status === 303 && loc.startsWith('https://freebuff.com/oidc/authorize'), `status ${res.status} -> ${loc.slice(0, 48)}`);
  const txn = (res.headers.getSetCookie?.() || []).some((c) => c.includes('freebuff_txn'));
  check('sign-in sets an OIDC transaction cookie', txn);

  // 2b. Callback route is owned by the worker (rejects a bare request, never 404/405)
  res = await mf.dispatchFetch(`${ORIGIN}/auth/freebuff/callback`, { redirect: 'manual' });
  check('GET /auth/freebuff/callback is a worker route', res.status >= 400 && res.status < 500, `status ${res.status}`);

  // 2c. Off-site returnTo must not be honoured
  res = await mf.dispatchFetch(`${ORIGIN}/auth/freebuff/signin?returnTo=${encodeURIComponent('https://evil.example/x')}`, { redirect: 'manual' });
  const txnCookie = (res.headers.getSetCookie?.() || []).find((c) => c.includes('freebuff_txn')) || '';
  const payload = txnCookie.match(/freebuff_txn[^=]*=([^;]+)/)?.[1];
  let returnPath = '';
  if (payload) {
    try { returnPath = JSON.parse(Buffer.from(payload.split('.')[0], 'base64url').toString()).r || ''; } catch { returnPath = ''; }
  }
  check('off-site returnTo is ignored', returnPath === '/' || returnPath === '', `stored returnTo ${JSON.stringify(returnPath)}`);

  // 3. Auth route wrong method -> 405 from the SDK, not a 404 from the asset layer
  res = await mf.dispatchFetch(`${ORIGIN}/auth/freebuff/session`, { method: 'POST', headers: { Origin: ORIGIN } });
  check('POST /auth/freebuff/session -> 405 (SDK route reached)', res.status === 405, `status ${res.status}`);

  // 4. Teacher login: wrong password
  res = await mf.dispatchFetch(`${ORIGIN}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ username: 'smoke.teacher', password: 'nope' }),
  });
  body = await res.json().catch(() => ({}));
  check('POST /api/auth/login wrong password -> 401 JSON', res.status === 401 && body.code === 'BAD_CREDENTIALS', `status ${res.status} code ${body.code}`);

  // 5. Teacher login: correct password returns a session cookie and the teacher session
  res = await mf.dispatchFetch(`${ORIGIN}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ username: 'smoke.teacher', password: 'Passw0rd!23' }),
  });
  body = await res.json().catch(() => ({}));
  const setCookie = res.headers.getSetCookie?.() || [];
  const cookie = setCookie.map((c) => c.split(';')[0]).join('; ');
  check('POST /api/auth/login correct password -> 200', res.status === 200, `status ${res.status}`);
  check('login sets the school session cookie', cookie.includes('elmt_staff='), cookie.slice(0, 40));
  check('login response is the teacher session', body.authenticated === true && body.role === 'teacher', `role ${body.role}`);

  // 6. That cookie authenticates the API
  res = await mf.dispatchFetch(`${ORIGIN}/api/session`, { headers: { Cookie: cookie } });
  body = await res.json();
  check('GET /api/session with cookie -> teacher', res.status === 200 && body.authenticated === true && body.staff?.username === 'smoke.teacher', `staff ${body.staff?.username}`);

  res = await mf.dispatchFetch(`${ORIGIN}/api/learners`, { headers: { Cookie: cookie } });
  check('GET /api/learners with cookie -> 200', res.status === 200, `status ${res.status}`);

  // 7. Sign out clears it
  res = await mf.dispatchFetch(`${ORIGIN}/api/auth/logout`, { method: 'POST', headers: { Origin: ORIGIN, Cookie: cookie } });
  const cleared = (res.headers.getSetCookie?.() || []).some((c) => c.includes('elmt_staff=;') || /elmt_staff=;|Max-Age=0/.test(c));
  check('POST /api/auth/logout clears the cookie', res.status === 200 && cleared, `status ${res.status}`);
  res = await mf.dispatchFetch(`${ORIGIN}/api/session`, { headers: { Cookie: cookie } });
  body = await res.json();
  check('session is guest after sign out', body.authenticated === false, `authenticated ${body.authenticated}`);

  // 8. Foreign origin mutation rejected
  res = await mf.dispatchFetch(`${ORIGIN}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: JSON.stringify({ username: 'smoke.teacher', password: 'Passw0rd!23' }),
  });
  check('foreign Origin POST -> 403', res.status === 403, `status ${res.status}`);

  // 9. Assets vs SPA shell
  const html = readFileSync('dist/index.html', 'utf8');
  const jsUrl = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/)?.[0];
  if (jsUrl) {
    res = await mf.dispatchFetch(`${ORIGIN}/${jsUrl}`);
    check('hashed JS asset served as JavaScript', res.status === 200 && (res.headers.get('content-type') || '').includes('javascript'), `status ${res.status} ${res.headers.get('content-type')}`);
  } else {
    check('hashed JS asset found in dist/index.html', false);
  }
  res = await mf.dispatchFetch(`${ORIGIN}/timetable`);
  const text = await res.text();
  check('client route /timetable serves the SPA shell', res.status === 200 && text.includes('<div id="root">'), `status ${res.status}`);
  // The old sign-in link pointed at /signin, which the SPA fallback answers with
  // the app shell — i.e. the visitor simply lands back on the sign-in screen.
  res = await mf.dispatchFetch(`${ORIGIN}/signin`, { redirect: 'manual' });
  const signinShell = await res.text();
  check('/signin is only the SPA shell (why the old link looped)', res.status === 200 && signinShell.includes('<div id="root">'), `status ${res.status}`);
} catch (e) {
  check('smoke run completed', false, String(e && e.stack || e));
} finally {
  await mf.dispose();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
