/**
 * tests/e2e/next-harness.mjs — общий запуск браузерных проверок новой версии (next.html): статический сервер над dist/,
 * Chromium в портретном телефоне 390×844 и сбор ошибок страницы (console.error, pageerror, 4xx).
 */

import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '../..');
export const DIST = path.join(ROOT, 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.jpg': 'image/jpeg',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
      const filePath = path.join(rootDir, cleanUrl === '/' ? 'next.html' : cleanUrl);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

/** Запускает сервер и браузер; fn(ctx) получает { page, open, errors, shot, port }. */
export async function withNextBrowser(fn, { shotDir = process.env.NEXT_SHOT_DIR || null, viewport = { width: 390, height: 844 }, allowErrors = [] } = {}) {
  assert.ok(fs.existsSync(path.join(DIST, 'next.html')), 'Сначала выполните npm run build');
  if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
  const { server, port } = await startStaticServer(DIST);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu', '--use-gl=angle', '--use-angle=swiftshader'] });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    // На CI без аппаратного GPU Canvas позволяет проверить игровые взаимодействия без медленного SwiftShader.
    // WebGL остаётся режимом по умолчанию для визуальных регрессий.
    if (process.env.NEXT_CANVAS === '1') await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...rest) {
        return /^webgl|experimental-webgl$/.test(type) ? null : get.call(this, type, ...rest);
      };
    });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}\n${(e.stack || '').split('\n').slice(1, 6).join('\n')}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) errors.push(`${r.status()} ${r.url()}`); });
    /** Открывает next.html с параметрами и ждёт активную сцену. */
    const open = async (query = '', scene = 'ExplorationScene', timeout = 20000) => {
      await page.goto(`http://127.0.0.1:${port}/next.html${query}`, { waitUntil: 'networkidle' });
      await page.waitForFunction((k) => window.__game?.scene?.isActive(k), scene, { timeout });
    };
    const shot = async (name) => { if (shotDir) await page.screenshot({ path: path.join(shotDir, `${name}.png`) }); };
    try {
      await fn({ page, open, errors, shot, port });
    } catch (e) {
      if (errors.length) console.error(`Ошибки страницы до падения:\n  ${errors.join('\n  ')}`);
      throw e;
    }
    const real = errors.filter((e) => !allowErrors.some((re) => re.test(e)));
    assert.deepEqual(real, [], 'на странице не должно быть ошибок');
  } finally {
    await browser.close();
    server.close();
  }
}

/**
 * Этап 8: новая игра начинается с ночи пролога. Проверкам других систем пролог не нужен:
 * 'porch' — крыльцо пройдено (Барсук в отряде, печать осмотрена); 'village' — весь пролог до калитки (двор, деревня и карта открыты).
 */
export async function skipPrologue(page, to = 'village') {
  await page.waitForFunction(() => !!window.__game?.scene?.getScene('ExplorationScene')?.prologue, null, { timeout: 15000 });
  await page.evaluate((t) => {
    const p = window.__game.scene.getScene('ExplorationScene').prologue;
    if (t === 'porch') p.skipPorch(); else p.skipToVillage();
    const u = window.__game.scene.getScene('UIScene');
    u.goalBanner?.destroy?.(); u.goalBanner = null;
  }, to);
}

/** Реальный переход из мира в «Сборы». Враг может ещё ждать загрузки картинки,
 * а затемнение камеры (450 мс игрового времени) на SwiftShader занимает много кадров. */
export async function openCombatPrep(page, spawnId) {
  await page.waitForFunction((id) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    return s.canAct() && !s.inTransition && s.time.now >= (s.combatBlockedUntil || 0)
      && s.enemies.some(e => e.id === id);
  }, spawnId, { timeout: 30000 });
  const started = await page.evaluate((id) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    s.startCombat(s.enemies.find(e => e.id === id));
    return s.inTransition && window.__witch.mode === 'transition';
  }, spawnId);
  assert.ok(started, 'мир принял вызов на бой: ' + spawnId);
  await page.waitForFunction(() => window.__game.scene.isActive('CombatScene'), null, { timeout: 60000 });
  const go = page.locator('#v2-ui [data-act="prep-go"]', { hasText: 'В бой!' });
  await go.waitFor({ timeout: 15000 });
  return go;
}
