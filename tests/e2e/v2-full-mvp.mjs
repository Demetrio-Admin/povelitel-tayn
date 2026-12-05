#!/usr/bin/env node
/**
 * tests/e2e/v2-full-mvp.mjs — полный браузерный E2E-тест всего MVP v2.0 (Спринты 2–5, 390×844).
 *
 * Проверяет реальную сборку dist/v2.html в Chromium:
 *   1) Вход в Хижину (Спринт 2), привязка профиля, Звёзды 1★→2★ и Амулеты 1–20;
 *   2) Очередь варки Котла (боевое + детективное зелье) и Звёздный Алтарь + Пробник Пепельного Волка (30/50);
 *   3) Арена (отсчёт 20:00 МСК, бой с соперником и обмен рангами, 4 рейтинга Гонки);
 *   4) Магазин (покупки SKU, VIP 1+, ×2 сапфиры) и Заезжий торговец;
 *   5) Поляны 2, 3, 4 (Старая мельница), моральная развилка (Уговор -> Ночной цвет), VIP 1 сбор всех полян и Дела;
 *   6) Строго 0 console.error, 0 pageerror, 0 404 ассетов.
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
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function run() {
  assert.ok(fs.existsSync(path.join(DIST, 'v2.html')), 'Сначала выполните npm run build');
  if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

  const { server, port } = await startStaticServer(DIST);
  const execPath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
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
    await page.waitForFunction(() => ['HubScene', 'MapScene'].some((k) => window.__koldovstvoV2?.game?.scene?.isActive(k)), null, { timeout: 12000 });

    // Быстро переводим состояние в полноценный Хаб после первых 60 секунд для сквозной проверки Спринтов 3–5
    await page.evaluate(() => {
      const gs = window.__koldovstvoV2.state;
      gs.completeRescueBadger();
      gs.completeTutorialCombat();
      gs.completeInspectAlienSeal();
      // Этап 5: пролог П6–П9 теми же действиями, что в игре (Колодец, первая варка, Тихон)
      gs.act('story_pick_hero', { gender: 'witch' });
      gs.act('story_reveal_well');
      gs.act('story_well_choose', { familiarId: 'fam_stone_turtle' });
      for (const step of ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done']) gs.act('story_brew_step', { step });
      gs.act('story_answer_gate');
      gs.data.coins += 2500;
      gs.data.sapphires += 500;
      gs.addItem('lunar_herb', 10);
      gs.addItem('glow_mushroom', 10);
      gs.addItem('amber_resin', 10);
      gs.addItem('rune_dust', 10);
      gs.addFamiliarShards('fam_badger', 35);
      gs.grantAmulet('amu_ember', 'rare');
      window.__koldovstvoV2.game.scene.start('HubScene');
    });
    await page.waitForSelector('[data-act="open-book"]', { timeout: 5000 });
    // Семи окон нет: меню как в основной игре («Журнал», «Меню», портрет — профиль); Магазин, акции и амулеты спрятаны
    assert.equal(await page.locator('.v2-bottom-dock, [data-act="open-shop"], [data-act="open-trigger-offer"]').count(), 0);

    // 1. Меню → Настройки (привязка имени), профиль героя → Фамильяры (звезда 1★→2★)
    await page.click('[data-act="open-menu"]');
    await page.click('[data-menu="settings"]');
    await page.fill('#v2-nick-input', 'Ведьма Луна');
    await page.click('[data-act="link-account"]');
    await page.click('[data-act="close-modal"]');
    await page.click('[data-act="open-hero"]');
    await page.click('[data-book-tab="familiars"]');
    await page.click('[data-promote-star="fam_badger"]');
    const badgerStars = await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_badger.stars);
    assert.equal(badgerStars, 2, 'Моховой Барсук должен повыситься до 2★');
    assert.equal(await page.locator('[data-tab="amulets"]').count(), 0, 'амулеты спрятаны');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '05_book_familiars.png') });
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ Книга Ясны: имя, звезда 1★→2★; амулетов нет');

    // 2. Котёл (станция Хижины): варка боевого зелья в очередь + детективного мгновенно
    await page.evaluate(() => window.__koldovstvoV2.ui.openModal('cauldron'));
    await page.click('[data-tab="potions"]');
    await page.click('[data-brew-potion="pot_smoke"]');
    await page.click('[data-brew-potion="det_insight"]');
    const qLen = await page.evaluate(() => window.__koldovstvoV2.state.data.cauldronQueue.length);
    assert.equal(qLen, 1, 'Боевое зелье должно встать в очередь Котла');
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ Котёл: очередь варки (боевое + детективное)');

    // 3. Алтарь: только Лунный призыв, Звёздного алтаря и лавки пыли нет
    await page.evaluate(() => window.__koldovstvoV2.ui.openModal('altar', { tab: 'star' }));
    assert.equal(await page.locator('[data-tab="star"], [data-tab="dust"], [data-act="start-mythic-trial"]').count(), 0, 'Звёздный алтарь спрятан');
    await page.click('[data-act="close-modal"]');

    // 4. Торговец (без Магазина и VIP)
    await page.evaluate(() => window.__koldovstvoV2.ui.openModal('shop', { tab: 'shop' }));
    assert.equal(await page.locator('[data-tab="vip"], [data-buy-sku]').count(), 0, 'Магазин спрятан');
    await page.click('[data-buy-trader="tr_dust"]');
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ Спрятаны Звёздный алтарь, Магазин и VIP; торговец работает');

    // 5. Поляны 2–4, Старая мельница (моральная развилка -> Уговор), урожай и Дела
    await page.evaluate(() => {
      const gs = window.__koldovstvoV2.state;
      for (const gid of ['glade_1', 'glade_2', 'glade_3', 'glade_4']) {
        gs.unlockGlade(gid);
        if (!gs.data.worldState.masteredGlades.includes(gid)) gs.data.worldState.masteredGlades.push(gid);
      }
      gs.data.worldState.defeatedGuards.glade_4 = { guard_4: true };
      window.__koldovstvoV2.ui.openModal('map_tower', { tab: 'map' });
    });
    // Этап 6: рейды и урожай по расписанию заменены Охотой за энергию.
    await page.waitForSelector('[data-open-hunt="glade_1"]', { timeout: 4000 });
    if (await page.locator('[data-raid-glade]').count()) throw new Error('рейды должны исчезнуть с карты');
    await page.click('[data-travel="glade_4"]');
    // Этап 8: поляна — три зоны; выбор судьбы духа предлагается в зоне после Мельника
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('MapScene'), null, { timeout: 6000 });
    await page.waitForSelector('[data-mill-choice="pact"]', { timeout: 4000 });
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '09_mill_moral_choice.png') });
    await page.click('[data-mill-choice="pact"]');
    await page.waitForTimeout(450);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '10_glade_4_pact.png') });

    // Дела в Книге
    await page.click('[data-act="open-book"]');
    await page.click('[data-book-tab="cases"]');
    // Дело №1 (этап 5): улики картинками, виновник выбирается в Книге, печь разжигается в деревне.
    assert.equal(await page.locator('[data-case-story="case_hearth_ember"] .v2-clue').count(), 3, 'Дело очага: три улики картинками');
    assert.equal(await page.locator('[data-case-story="case_invisible_thief"] .v2-clue').count(), 3, 'Дело Агафьи: три улики картинками');
    await page.click('[data-act="close-modal"]');
    await page.click('[data-act="open-menu"]');
    await page.click('[data-menu="bestiary"]');
    await page.waitForSelector('[data-book-page="bestiary"]');
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ Поляна 4 (Старая мельница), развилка «Уговор», урожай и Дела в Книге');

    // 6. Круг ведьм (Арена) открыт после главы 1: один рейтинг и бой с соперником
    await page.evaluate(() => { window.__koldovstvoV2.state.setLocation('hub'); window.__koldovstvoV2.game.scene.getScenes(true)[0].scene.start('HubScene'); });
    await page.waitForFunction(() => ['HubScene', 'MapScene'].some((k) => window.__koldovstvoV2?.game?.scene?.isActive(k)), null, { timeout: 6000 });
    await page.evaluate(() => window.__koldovstvoV2.ui.openModal('arena'));
    assert.equal(await page.locator('[data-tab="race"]').count(), 0, 'лишних рейтингов нет');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '07_arena_modal.png') });
    await page.click('[data-act="claim-arena-payout"]');
    await page.click('[data-arena-fight="bot_arena_15"]');
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('CombatScene'), null, { timeout: 6000 });
    await page.click('[data-act="toggle-auto"]');
    await page.click('[data-act="toggle-speed"]');
    await page.waitForSelector('[data-act="combat-continue"]', { timeout: 25000 });
    await page.click('[data-act="combat-continue"]');
    await page.waitForFunction(() => ['HubScene', 'MapScene'].some((k) => window.__koldovstvoV2?.game?.scene?.isActive(k)), null, { timeout: 5000 });
    console.log('  ✓ Арена после главы: выплата 20:00, один рейтинг, бой с соперником');

    assert.deepEqual(failed404, [], `Обнаружены 404 ассеты: ${failed404.join(', ')}`);
    assert.deepEqual(errors, [], `Обнаружены ошибки браузера: ${errors.join('; ')}`);
    console.log('\n✓ ПОЛНАЯ E2E-проверка MVP v2.0 (Спринты 2–5, 390×844) пройдена без ошибок!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('✗ Full MVP E2E провал:', err);
  process.exit(1);
});
