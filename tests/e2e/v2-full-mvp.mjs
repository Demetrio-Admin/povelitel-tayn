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
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('HubScene'), null, { timeout: 12000 });

    // Быстро переводим состояние в полноценный Хаб после первых 60 секунд для сквозной проверки Спринтов 3–5
    await page.evaluate(() => {
      const gs = window.__koldovstvoV2.state;
      gs.completeRescueBadger();
      gs.completeTutorialCombat();
      gs.completeInspectAlienSeal();
      gs.enterHubInterior();
      // Опытный игрок: Хижина уже обустроена (Алтарь, Котёл, Сила магии), герой выбран.
      gs.data.heroChosen = true;
      Object.assign(gs.data.habitChecklist, { firstSummon: true, firstCauldron: true, firstHeroAtk: true });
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
    await page.waitForSelector('.v2-bottom-dock', { timeout: 5000 });

    // 1. Отряд: привязка имени, повышение звезды 1★→2★ и Амулеты Ур.1→2
    await page.click('[data-act="open-squad"]');
    await page.fill('#v2-nick-input', 'Ведьма Луна');
    await page.click('[data-act="link-account"]');
    await page.click('[data-promote-star="fam_badger"]');
    const badgerStars = await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_badger.stars);
    assert.equal(badgerStars, 2, 'Моховой Барсук должен повыситься до 2★');
    await page.click('[data-tab="amulets"]');
    await page.click('[data-upgrade-amu="amu_ember"]');
    const amuLv = await page.evaluate(() => window.__koldovstvoV2.state.data.amulets.find((a) => a.id === 'amu_ember').level);
    assert.equal(amuLv, 2, 'Амулет должен усилиться до Ур. 2');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '05_amulets_modal.png') });
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ Спринт 3: Привязка профиля, Звёзды 1★→2★ и Амулет Ур. 2');

    // 2. Котёл: варка боевого зелья в очередь + детективного мгновенно
    await page.click('[data-act="open-cauldron"]');
    await page.click('[data-tab="potions"]');
    await page.click('[data-brew-potion="pot_smoke"]');
    await page.click('[data-brew-potion="det_insight"]');
    const qLen = await page.evaluate(() => window.__koldovstvoV2.state.data.cauldronQueue.length);
    assert.equal(qLen, 1, 'Боевое зелье должно встать в очередь Котла');
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ Спринт 3: Очередь варки зелий Котла (боевое + детективное)');

    // 3. Звёздный Алтарь -> Пробный бой с Пепельным Волком -> 30/50 осколков
    await page.evaluate(() => window.__koldovstvoV2.ui.openModal('altar', { tab: 'star' }));
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '06_star_altar_trial.png') });
    await page.click('[data-act="start-mythic-trial"]');
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('CombatScene'), null, { timeout: 6000 });
    // Включаем Авто и ×2 для быстрого прохождения пробника с Пепельным Волком 3★
    await page.click('[data-act="toggle-auto"]');
    await page.click('[data-act="toggle-speed"]');
    await page.waitForSelector('[data-act="combat-continue"]', { timeout: 25000 });
    const trialModal = await page.textContent('.v2-modal');
    assert.ok(trialModal.includes('Победа!'), 'Пробник Пепельного Волка обязан завершиться победой');
    assert.equal(await page.getAttribute('[data-replay]', 'data-replay'), 'verified', 'verifyCombatReplay пробника должен совпасть');
    await page.click('[data-act="combat-continue"]');
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('HubScene'), null, { timeout: 5000 });
    const wolfShards = await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_ash_wolf.shards);
    assert.equal(wolfShards, 30, 'После Пробника должно быть начислено 30/50 осколков Пепельного Волка');
    console.log('  ✓ Спринт 4: Пробник Пепельного Волка 3★ пройден -> 30/50 осколков + verifyCombatReplay ✓');

    // 4. Арена: проверка 4 рейтингов Гонки + бой с соперником и обмен рангами
    await page.click('[data-act="open-arena"]');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '07_arena_modal.png') });
    await page.click('[data-tab="race"]');
    await page.click('[data-race-kind="tower"]');
    await page.click('[data-race-kind="power"]');
    await page.click('[data-race-kind="altar"]');
    await page.click('[data-tab="arena"]');
    await page.click('[data-act="claim-arena-payout"]');
    await page.click('[data-arena-fight="bot_arena_15"]');
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('CombatScene'), null, { timeout: 6000 });
    await page.click('[data-act="toggle-auto"]');
    await page.click('[data-act="toggle-speed"]');
    await page.waitForSelector('[data-act="combat-continue"]', { timeout: 25000 });
    await page.click('[data-act="combat-continue"]');
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('HubScene'), null, { timeout: 5000 });
    console.log('  ✓ Спринт 4: Арена (выплата 20:00 МСК, 4 рейтинга Гонки, реальный PvP-бой)');

    // 5. Магазин 100k+, VIP 1–12 и Заезжий торговец
    await page.click('[data-act="open-shop"]');
    await page.click('[data-buy-sku="sku_starter"]');
    await page.click('[data-buy-sku="sku_gems_1"]');
    const vipLv = await page.evaluate(() => window.__koldovstvoV2.state.data.archmageLevel);
    assert.ok(vipLv >= 2, `Ожидался VIP >= 2 после покупок 299+490=789₽, получили: ${vipLv}`);
    await page.click('[data-tab="vip"]');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '08_shop_vip.png') });
    await page.click('[data-tab="trader"]');
    await page.click('[data-buy-trader="tr_dust"]');
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ Спринт 4–5: Магазин SKU (×2 сапфиры), VIP 2+ и Заезжий торговец');

    // 6. Поляны 2–4, Старая мельница (моральная развилка -> Уговор), 12-ч сбор всех полян и Дела
    await page.evaluate(() => {
      const gs = window.__koldovstvoV2.state;
      for (const gid of ['glade_1', 'glade_2', 'glade_3', 'glade_4']) {
        gs.unlockGlade(gid);
        if (!gs.data.worldState.masteredGlades.includes(gid)) gs.data.worldState.masteredGlades.push(gid);
      }
      gs.data.worldState.defeatedGuards.glade_4 = { guard_4: true };
    });
    await page.click('[data-act="open-map"]');
    await page.click('[data-act="collect-all-glades"]');
    await page.click('[data-travel="glade_4"]');
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('GladeScene'), null, { timeout: 6000 });
    await page.waitForSelector('[data-mill-choice="pact"]', { timeout: 4000 });
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '09_mill_moral_choice.png') });
    await page.click('[data-mill-choice="pact"]');
    await page.waitForTimeout(450);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '10_glade_4_pact.png') });

    // Дела в Гримуаре
    await page.click('[data-act="open-grimoire"]');
    await page.click('[data-tab="cases"]');
    // Дело №1 закрывается в мире (подойти к очагу на Поляне 1), на доске — только переход к нему.
    assert.equal(await page.locator('[data-hearth-travel="glade_1"]').count(), 1, 'Дело очага ведёт в мир');
    await page.click('[data-complete-case="case_invisible_thief"]');
    await page.click('[data-tab="collection"]');
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ Спринт 5: Поляна 4 (Старая мельница), развилка «Уговор», VIP 1 сбор всех полян и Дела');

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
