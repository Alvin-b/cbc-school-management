# ElimuTrack Enterprise — CBC School SaaS

A Cloudflare Workers SPA: React 18 frontend + a Cloudflare-worker API that talks to Cloudflare D1.

This is the project behind `site-4457d1964dd64e19ba7fec208a2066ee.freebuff.page`.

## What you get

- Teacher sign-in form (`/signin` → `POST /api/auth/login`)
- Email/password sign-in for school administrators; school-issued username/password login for teachers
- Dashboard, marksbook, attendance, broadsheet, report cards, pathways, fees, WhatsApp, schemes, timetable, record of work, progress, KICD designs, approved resources
- Multi-tenant D1 schema: one tenant per school, staff scoper per teacher

## Source of truth for the deployed worker

The deployed worker is **not** the raw `src/` or `worker/src/index.js`. It is the bundled
`dist-worker/index.js`, produced by `npm run build` (vite build + esbuild bundle). The bundle
is never hand-patched: auth routes, API routes and static asset routing all come from
`worker/src/index.js`, so a rebuild always reproduces the deployed worker exactly.

Always deploy from `dist/` + `dist-worker/index.js`. Never deploy source files directly.

## Prerequisites

- Node 18+ (tested on Node 20/22; the project uses `"type": "module"`)
- A Cloudflare account with Wrangler installed, used only for:
  - Wrangler config for D1/Assets bindings
  - `wrangler d1 execute` to seed the local DB schema
  - `wrangler dev` for local preview with the bundled worker + assets
- For a real hosted build you also need:
  - Cloudflare D1 database bound as `DB`
  - Cloudflare Assets binding bound as `ASSETS`

Do **not** commit `.env`, `.dev.vars`, `wrangler.*.jsonc` with real secrets, or any
`OPENAI_API_KEY` / auth client secrets. Keep secrets in your host secrets store.

## Local install

```bash
npm install
```

If you prefer, use `pnpm install` or `yarn` — the lockfile is committed.

## Build

```bash
npm run build
```

That runs:

1. `vite build` → `dist/` (SPA, hashed JS/CSS in `dist/assets/`)
2. `node scripts/build-worker.mjs` → `dist-worker/index.js` (worker bundle)

To get a deployable artifact for Freebuff Sites-style hosting, run:

```bash
npm run build:sites
```

`build:sites` produces:

- `dist/` — SPA, with `dist/assets/index-*.js` and `dist/assets/index-*.css`
- `dist-worker/index.js` — worker bundle **with asset paths patched into it**
- `dist/sites/manifest.json` — manifest for the deploy tool

If you just want a clean rebuild of the worker from source, use the helper:

```bash
node scripts/build-worker.mjs
```

## Live smoke test

Before and after deploy, run the smoke test against your deployed URL:

```bash
node scripts/smoke-test-live.mjs
```

It checks:

- `/` and `/signin` return the SPA
- `/api/session` returns JSON, not the SPA HTML
- `/api/auth/login` accepts `POST` (not `405 Method Not Allowed`)
- the pinned asset URLs actually serve JS/CSS, not the SPA HTML

You should see `RESULT: PASS`. If the pinned build artifacts do not match the live
HTML, the script also prints a clear `MISSING`/`PENDING` note.

## Freebuff Sites deployment

If you are deploying through Freebuff Sites, use the Sites tooling, not raw Wrangler.

### Deploy the current `dist/` + `dist-worker/index.js`

```bash
node scripts/prepare-sites-deploy.mjs
```

That helper:

1. Rebuilds the worker from source (`node scripts/build-worker.mjs`)
2. Pins `dist/sites/manifest.json` to the exact `dist/assets/index-*.js` and
   `dist/assets/index-*.css` produced by `vite build`

Then deploy the pinned manifest:

```bash
# Replace the UUID each time you deploy.
node scripts/check-deploy-artifacts.mjs --site-id site-4457d1964dd64e19ba7fec208a2066ee --request-id <uuid>
```

If you are using the Freebuff Sites tools directly, the manifest already points at:

- `dist-worker/index.js` as the worker module
- `dist/index.html` as the SPA entry
- `dist/assets/` as the assets directory

### Site ID

This repo is published to `site-4457d1964dd64e19ba7fec208a2066ee.freebuff.page`.
When you deploy to another site, update the `BASE` constant in
`scripts/smoke-test-live.mjs` and the site id in any Sites tooling commands.

## Local Wrangler preview

You can run the same bundle locally before deploying.

```bash
npm run worker:dev
```

That command:

1. Rebuilds `dist-worker/index.js`
2. Patches asset paths inside it (so it can serve `dist/assets/*.js/css`)
3. Starts `wrangler dev --config wrangler.local.jsonc`

`wrangler.local.jsonc` expects:

- `ASSETS` binding to `./dist`
- `DB` binding to a local D1 database named `elimutrack`
- `APP_ORIGIN` for local auth dev

## Database setup (local)

1. Create a local D1 database named `elimutrack` and bind it as `DB` in your Wrangler
   config / local vars.
2. Run the schema:

```bash
npm run db:local
```

That runs:

```bash
wrangler d1 execute elimutrack --config wrangler.local.jsonc --local --file worker/schema.sql
```

`worker/schema.sql` is the full schema: tenants, learners, marks, attendance, observations,
payments, staff, staff_classes, staff_services, staff_sessions, admin_accounts,
admin_account_sessions, lesson plans, schemes,
timetable, record of work, progress, fees, KICD designs, approved resources, KLB books/topics,
mappings, school settings, SMS/WhatsApp logs.

## Administrator account creation and sign-in

Administrators can create an account directly from the sign-in page with their name, email, and a
password of at least 12 characters. Registration creates a separate Starter Trial school workspace
and signs the administrator in. Passwords are PBKDF2-hashed in the Worker; session tokens are
random, HttpOnly cookies stored only as hashes in D1. See the [administrator accounts guide](docs/ADMIN_ACCOUNTS.md).
Teacher login continues to use the school's issued username and password.

## Hosting elsewhere (non-Freebuff)

This is a Workers app. To host it somewhere else you need:

- A Workers-compatible runtime, or a translator of your own
- A SQLite database with the D1-compatible API, or a replacement for `env.DB`
- An asset-serving layer for `dist/` (static files + SPA fallback to `dist/index.html`)

If you are moving off Cloudflare, the two bindings to replace are:

- `env.DB` — current code uses `env.DB.prepare(...).bind(...).first()/run()/all()/batch()`
- `env.ASSETS` — current code fetches assets from this binding for the SPA

Everything else is plain ES module worker code with no Node/bundler runtime dependency at
request time.

## Repo hygiene

- Commit `dist/` artifacts for deployment: `dist/`, `dist-worker/index.js`,
  `dist/sites/manifest.json`
- Do **not** commit local D1 files, `.env`, `.dev.vars`, or secrets
- Keep `worker/schema.sql` in sync with whatever the worker expects
- After any worker source change, rebuild with `npm run build` (or `build:sites`) before
  deploying

## If something is broken after deploy

1. Rebuild from source: `npm run build:sites`
2. Verify the deployed worker is the patched bundle (`dist-worker/index.js`), not the old
   `sites-worker.js` or any stale copy
3. Run `node scripts/smoke-test-live.mjs` against the live URL
4. Confirm `/api/auth/login` accepts POST and `/api/session` returns JSON
5. If a new admin cannot register, verify the Worker is connected to the intended D1 database and
   that the auth tables were created by the Worker or `worker/schema.sql`

## Sign-in problems this project has had

Two classes of failure have shown up in production.

### `/api/auth/login` returning `405 Method Not Allowed`

This is the teacher sign-in 405.

- The deployed worker answered `OPTIONS /api/auth/login` with `405` and `Content-Length: 0`.
- That means the route table for that path did not include the POST handler, so the worker
  could not answer preflights or credentials submissions for that endpoint.
- Root cause in this repo was that the deployed bundle was not the rebuilt `dist-worker/index.js`,
  so changes to `worker/src/index.js` were never reaching the live site.
- Real fix:
  1. Rebuild the worker from source with `node scripts/build-worker.mjs` (or `npm run build:sites`)
  2. Deploy `dist-worker/index.js` + `dist/`
  3. Confirm `POST /api/auth/login` now returns `400/401/200` instead of `405`

### Administrator cannot create an account or sign in

- A new registration requires a name, a valid email, and a password of at least 12 characters.
- An existing email returns `409 ACCOUNT_EXISTS`; use the administrator sign-in form instead.
- Verify `GET /api/session` returns JSON and that the Worker is connected to D1. The Worker creates
  the administrator account/session tables on its first API request; `npm run db:local` applies
  the complete schema explicitly for local development.
- Email ownership is not verified and password recovery is not yet available; administrators should
  register using an email they control and retain their password securely.

## If you only want to run the frontend locally

```bash
npm run dev
```

That starts Vite on port 5173. API calls to `/api/*` are proxied to
`http://127.0.0.1:8787`, so you normally run the worker (`npm run worker:dev`) in a second
terminal.

## Scripts reference

- `scripts/build-worker.mjs` — bundles `worker/src/index.js` into `dist-worker/index.js`
- `scripts/prepare-sites-deploy.mjs` — rebuild + manifest pin in one step
- `scripts/check-deploy-artifacts.mjs` — sanity-check that a manifest’s asset tokens match
  the files in `dist/`
- `scripts/smoke-test-live.mjs` — live checks against the deployed site
