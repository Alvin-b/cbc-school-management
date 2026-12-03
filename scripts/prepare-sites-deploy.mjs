#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

function run(cmd) {
  console.log('run:', cmd);
  execSync(`node "${join(ROOT, cmd)}"`, { stdio: 'inherit', cwd: ROOT });
}

// The worker bundle is produced from worker/src/index.js only. The old
// patch-worker-bundle / patch-worker-assets steps rewrote the built bundle with
// copies stored in sites-worker.js, which silently reverted the auth routes.
run('scripts/build-worker.mjs');
run('scripts/patch-manifest.mjs');

console.log('prepared deploy artifacts: dist/ + dist-worker/index.js + dist/sites/manifest.json');
