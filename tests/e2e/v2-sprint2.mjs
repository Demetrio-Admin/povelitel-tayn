#!/usr/bin/env node
/**
 * tests/e2e/v2-sprint2.mjs — браузерный E2E smoke-тест Спринта 2 (390×844 mobile viewport).
 *
 * Проверяет реальную сборку dist/v2.html в Chromium:
 *   1) Мгновенный гостевой старт (0–5 с): вступление движком (пропуск касанием), без ошибок консоли и 404;
 *   2) Сценарий первых 60 секунд: Кот -> Огонь по терновнику -> спасение Барсука ->
 *      учебный бой с тренером (Огонь заблокирован до паса Барсука) и реакцией «Добивание»
 *      + verifyCombatReplay -> «Взгляд сквозь морок» -> «Чужая печать» -> вход в Хижину -> выбор героя;
 *   3) «Обустройство Хижины» 2/5 -> 5/5: призыв Спорика с показом спутника -> отвар в Котле ->
 *      усиление базовой атаки Ст.1→2; Арена и Магазин скрыты до конца обустройства;
 *   4) Переход на Поляну 1 и тап-ходьба к очагу.
 */

import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST = path.join(ROOT, 'dist');
const SHOT_DIR = process.env.V2_SHOT_DIR || null;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const filePath = path.join(rootDir, cleanUrl === '/' ? 'v2.html' : cleanUrl);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function run() {
  assert.ok(fs.existsSync(path.join(DIST, 'v2.html')), 'Сначала выполните npm run build');
  if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

  const { server, port } = await startStaticServer(DIST);
  const execPath = process.env.V2_CHROME_BIN || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
  const browser = await chromium.launch({
    headless: true,
    executablePath: execPath || undefined,
    args: ['--no-sandbox', '--disable-gpu', '--use-gl=angle', '--use-angle=swiftshader'],
  });

  const errors = [];
  const failed404 = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) failed404.push(`${r.status()} ${r.url()}`); });

    await page.goto(`http://127.0.0.1:${port}/v2.html?reset`, { waitUntil: 'networkidle' });

    // 1. Ждём мгновенный старт HubScene (0–5 с): вступление движком, пропуск касанием, реплика Кота
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('HubScene'), null, { timeout: 12000 });
    const intro = page.locator('[data-act="skip-intro"]');
    await intro.waitFor({ timeout: 5000 });
    assert.match(await intro.innerText(), /Колдовство/);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '00_cold_open.png') });
    await intro.dispatchEvent('pointerdown');
    await page.waitForSelector('.v2-dialogue', { timeout: 5000 });
    const catLine = await page.textContent('.v2-dialogue-text');
    assert.ok(catLine.includes('Жги! Опять Барсука оплело!'), `Ожидалась реплика Кота, получили: ${catLine}`);
    const guestId = await page.evaluate(() => window.__koldovstvoV2.state.data.userId);
    assert.ok(guestId.startsWith('guest_'), 'Гостевая сессия должна создаться на 1-й секунде');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '01_porch_60s.png') });
    console.log('  ✓ 0–15 с: Мгновенный гостевой старт + сцена крыльца и реплика Кота');

    // 2. Тап по терновнику (x=315/540, y=620/960 внутри #v2-frame) -> спасение Барсука -> учебный бой
    const frameBox = await page.locator('#v2-frame').boundingBox();
    assert.ok(Math.abs(frameBox.width / frameBox.height - 9 / 16) < 0.003, 'Рамка должна сохранять 9:16');
    assert.equal(await page.locator('[data-act="sight"]').count(), 0, 'До улики не отвлекаем Взглядом');
    const fireAction = page.getByRole('button', { name: 'Огонь', exact: true });
    assert.ok((await fireAction.boundingBox()).height >= 48, 'Мобильная цель применения Огня — не менее 48 px');
    await fireAction.tap();

    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('CombatScene'), null, { timeout: 8000 });
    const badgerUnlocked = await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_badger.unlocked);
    assert.equal(badgerUnlocked, true, 'Моховой Барсук должен присоединиться после сжигания терновника');
    console.log('  ✓ 15–35 с: Барсук спасён Огнём, запущен учебный бой в CombatScene');

    // 3. Тренер: до паса Барсука Огонь заблокирован; после метки кнопка подсвечена, жмём до победы
    await page.waitForSelector('[data-spell="spell_fire"]', { timeout: 5000 });
    assert.equal(await page.locator('[data-spell="spell_fire"]').isDisabled(), true, 'До паса Барсука Огонь ждёт');
    await page.waitForSelector('.v2-cast-btn.coach[data-spell="spell_fire"]', { timeout: 8000 });
    assert.match(await page.textContent('[data-ref="coach"]'), /Жми Огонь/);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '02_combat_tutorial.png') });
    for (let i = 0; i < 40; i++) {
      const done = await page.locator('[data-act="combat-continue"]').isVisible().catch(() => false);
      if (done) break;
      const fireBtn = page.locator('[data-spell="spell_fire"]');
      if (await fireBtn.isEnabled().catch(() => false)) {
        await fireBtn.click({ timeout: 1200 }).catch(() => {});
      }
      await page.waitForTimeout(500);
    }
    await page.waitForSelector('[data-act="combat-continue"]', { timeout: 15000 });
    const modalText = await page.textContent('.v2-modal');
    assert.ok(modalText.includes('Победа!') && modalText.includes('Добивание'), `Ожидалась победа с первой реакцией: ${modalText}`);
    assert.equal(await page.getAttribute('[data-replay]', 'data-replay'), 'verified', 'verifyCombatReplay должен совпасть');
    await page.click('[data-act="combat-continue"]');
    console.log('  ✓ Победа в учебном бою с реакцией «Добивание» + verifyCombatReplay подтверждён');

    // 4. 35–60 с: «Взгляд сквозь морок» -> «Чужая печать» -> вход в Хижину
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('HubScene'), null, { timeout: 5000 });
    await page.click('[data-act="sight"]');
    await page.waitForSelector('[data-act="dlg-cta"]', { timeout: 4000 });
    const sealText = await page.textContent('.v2-dialogue-text');
    assert.ok(sealText.includes('чужая печать'), `Ожидалась реплика о Чужой печати: ${sealText}`);
    await page.click('[data-act="dlg-cta"]');
    await page.waitForSelector('[data-pick-hero="warlock"]', { timeout: 5000 });
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '03a_hero_choice.png') });
    await page.click('[data-pick-hero="warlock"]');
    assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.data.heroGender), 'warlock', 'Выбор героя сохраняется');
    await page.waitForSelector('.v2-bottom-dock', { timeout: 5000 });
    const setupStrip = page.getByRole('region', { name: 'Обустройство Хижины' });
    assert.match(await setupStrip.innerText(), /2\/5/, 'Фора: два шага уже засчитаны за крыльцо');
    assert.equal(await page.locator('[data-act="open-arena"], [data-act="open-shop"], [data-act="open-trigger-offer"]').count(), 0, 'До обустройства нет Арены, Магазина и акций');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '03_hub_cottage.png') });
    await page.getByRole('button', { name: 'Гримуар', exact: true }).tap();
    const investigation = page.getByRole('region', { name: 'Чужая печать' });
    assert.match(await investigation.innerText(), /1 \/ 5 улик/);
    assert.equal(await investigation.locator('.is-found').count(), 1);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '03b_grimoire.png') });
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ 35–60 с: Взгляд сквозь морок -> Чужая печать -> открыта Хижина');

    // 5. 1:00–3:00: Алтарь (Спорик) -> Котёл (слот 0 + Атака Ст.2) -> Поляна 1
    await page.getByRole('button', { name: 'К алтарю', exact: true }).tap();
    await page.click('[data-act="summon-lunar"]');
    const sporik = await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_hedgehog.unlocked);
    assert.equal(sporik, true, '1-й призыв Алтаря обязан выдать Спорика');
    const reveal = page.getByRole('dialog', { name: /Новый спутник/ });
    assert.match(await reveal.innerText(), /Спорик/);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '03c_summon_reveal.png') });
    await page.click('[data-act="reveal-take"]');

    await page.getByRole('button', { name: 'К котлу', exact: true }).tap();
    await page.click('[data-brew-slot="0"]');
    await page.click('[data-act="close-modal"]');
    await page.getByRole('button', { name: 'Усилить', exact: true }).tap();
    await page.click('[data-act="upgrade-hero-atk"]');
    const atkStage = await page.evaluate(() => window.__koldovstvoV2.state.data.heroAtkStage);
    assert.equal(atkStage, 2, 'Базовая атака героя должна вырасти до Ступени 2');
    await page.click('[data-act="close-modal"]');
    await page.waitForFunction(() => document.querySelector('.v2-dialogue-text')?.textContent.includes('Хижина ожила'), null, { timeout: 4000 });
    assert.equal(await setupStrip.count(), 0, 'Полоса обустройства уходит после 5/5');
    assert.ok(await page.locator('[data-act="open-arena"]').count() > 0, 'После обустройства открыта Арена');
    console.log('  ✓ 1:00–3:00: Спорик призван, отвар Котла сварен, атака Ст.2, Хижина обустроена 5/5');

    // 6. Доска дел -> Светлячковая опушка -> подход и применение Огня к очагу.
    await page.getByRole('button', { name: 'Гримуар', exact: true }).tap();
    await page.getByRole('button', { name: 'Доска дел', exact: true }).tap();
    await page.getByRole('button', { name: 'К погасшему очагу', exact: true }).tap();
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('GladeScene'), null, { timeout: 5000 });
    const target = await page.evaluate(() => {
      const scene = window.__koldovstvoV2.game.scene.getScene('GladeScene');
      const p = scene.stage.props.find(x => x.id === 'baker_hearth');
      return { x: p.x - scene.cameras.main.scrollX, y: p.y - scene.cameras.main.scrollY - 38 };
    });
    await page.touchscreen.tap(frameBox.x + frameBox.width * target.x / 540, frameBox.y + frameBox.height * target.y / 960);
    await page.getByRole('button', { name: 'Разжечь', exact: true }).tap({ timeout: 5000 });
    assert.ok(await page.evaluate(() => window.__koldovstvoV2.state.data.casesCompleted.includes('case_hearth_ember')));
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '04_glade_1.png') });
    console.log('  ✓ На Светлячковой опушке персонаж подошёл и разжёг очаг.');

    await page.goto(`http://127.0.0.1:${port}/v2.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('GladeScene'));
    assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.data.heroAtkStage), 2, 'Вход без reset сохраняет прогресс');
    assert.ok(await page.evaluate(() => window.__koldovstvoV2.game.scene.getScene('GladeScene').stage.props.some(p => p.id === 'baker_hearth_lit')), 'Очаг остается разожжённым');

    assert.deepEqual(failed404, [], `Обнаружены 404 ассеты: ${failed404.join(', ')}`);
    assert.deepEqual(errors, [], `Обнаружены ошибки браузера: ${errors.join('; ')}`);
    console.log('\n✓ E2E браузерная проверка Спринта 2 (390×844) полностью пройдена без ошибок!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('✗ E2E провал:', err);
  process.exit(1);
});
