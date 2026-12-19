/** Rebuild online/economy/release from the sources, reproducibly:
 *   node tools/economy/build-online-release.mjs
 * 1. Vite builds economy.html with the public Supabase test-project values.
 * 2. prepare-preview.mjs copies the bundle and only the assets the game loads.
 * 3. The release folder is replaced as a whole; nothing is patched by hand.
 * The economy-progress Edge file is regenerated too, so the server replays
 * ledgers with exactly the rules in this build.
 */
import { build } from 'vite';
import { execFileSync } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

const config = JSON.parse(await readFile(resolve('online/economy/online-public.json'), 'utf8'));
if (!/^[a-z0-9]{20}$/.test(config.projectRef) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey))
  throw new Error('online-public.json must hold a project ref and a publishable (never a service) key');
const temp = resolve('dist-economy-online-release');
const release = resolve('online/economy/release');
process.env.VITE_ECONOMY_ONLINE_PROJECT_REF = config.projectRef;
process.env.VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY = config.publishableKey;
await rm(temp, { recursive: true, force: true });
await build({ configFile: resolve('vite.economy.config.js'), logLevel: 'warn', build: { outDir: temp, emptyOutDir: true } });
await rm(release, { recursive: true, force: true });
execFileSync(process.execPath, ['tools/economy/prepare-preview.mjs', release, temp], { stdio: 'inherit' });
await rm(temp, { recursive: true, force: true });
execFileSync(process.execPath, ['tools/economy/build-progress-edge.mjs'], { stdio: 'inherit' });
console.log('Release rebuilt in ' + release);
