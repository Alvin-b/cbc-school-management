#!/usr/bin/env node
/**
 * Local dev server for the built Worker + static assets.
 *
 * `wrangler dev` does not bind a port on every machine, so this starts the same
 * worker bundle (dist-worker/index.js), the same dist/ assets and an isolated
 * local D1 through Miniflare's HTTP server instead. Behaviour matches
 * wrangler.local.jsonc: worker first, then assets.
 *
 *   npm run build && node scripts/dev-server.mjs
 *   PORT=8787 D1_PERSIST=.wrangler/dev-d1 node scripts/dev-server.mjs
 *
 * D1 defaults to wrangler's own local state directory so this server and
 * `wrangler dev` see the same local database.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Miniflare } from 'miniflare';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Some shells export PORT=0; treat that as unset so we get a predictable port that
// matches APP_ORIGIN in wrangler.local.jsonc.
const port = Number(process.env.PORT) || 8787;
// Default to the host in wrangler.local.jsonc's APP_ORIGIN: cookies are host-only,
// so serving on 127.0.0.1 while APP_ORIGIN says localhost breaks the OIDC round trip.
const host = process.env.HOST || 'localhost';
const d1Persist = process.env.D1_PERSIST
  ? path.resolve(root, process.env.D1_PERSIST)
  : path.resolve(root, '.wrangler/state/v3/d1');

// Read vars straight from wrangler.local.jsonc so there is one source of truth.
function readLocalVars() {
  const raw = readFileSync(path.join(root, 'wrangler.local.jsonc'), 'utf8')
    // strip // comments but keep URLs intact
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\/\/[^"\n]*$/gm, '');
  try {
    return JSON.parse(raw).vars || {};
  } catch {
    return {};
  }
}

const vars = readLocalVars();

const mf = new Miniflare({
  modules: true,
  scriptPath: path.join(root, 'dist-worker/index.js'),
  compatibilityDate: '2025-06-01',
  compatibilityFlags: ['nodejs_compat'],
  assets: {
    directory: path.join(root, 'dist'),
    binding: 'ASSETS',
    // The worker serves /api and /auth itself, then hands the rest to ASSETS.
    routerConfig: { has_user_worker: true, invoke_user_worker_ahead_of_assets: true },
  },
  d1Databases: { DB: 'local' },
  d1Persist,
  bindings: { ...vars },
  host,
  port,
});

await mf.ready;
const url = process.env.PUBLIC_URL || `http://${host}:${port}`;
console.log(`\nElimuTrack dev server ready: ${url}`);
console.log(`D1 persisted in ${d1Persist}\n`);

const shutdown = async () => {
  await mf.dispose();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
