#!/usr/bin/env node
/**
 * tests/e2e/v2-sprint2.mjs — браузерный E2E smoke-тест Спринта 2 (390×844 mobile viewport).
 *
 * Проверяет реальную сборку dist/v2.html в Chromium:
 *   1) Мгновенный гостевой старт (0–5 с): вступление движком (пропуск касанием), без ошибок консоли и 404;
 *   2) Сценарий первых 60 секунд: Кот -> Огонь по терновнику -> спасение Барсука ->
 *      учебный бой с тренером (Огонь заблокирован до паса Барсука) и реакцией «Добивание»
 *      + verifyCombatReplay -> «Взгляд сквозь морок» -> «Чужая печать» -> выбор героя;
 *   3) Этап 5, пролог П7–П9 на дворе: Лунный колодец (один из трёх), первая варка в 6 шагов,
 *      стук Тихона; деревня и первая улика дела пекаря; сохранение после перезагрузки.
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
    await page.waitForFunction(() => ['HubScene', 'MapScene'].some((k) => window.__koldovstvoV2?.game?.scene?.isActive(k)), null, { timeout: 12000 });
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
    // Как в основной ветке: на телефоне игра во всю высоту экрана (портрет от 9:16 до 9:19.5)
    const vp = page.viewportSize();
    assert.ok(Math.abs(frameBox.height - vp.height) < 2, 'Рамка во всю высоту телефона');
    assert.ok(frameBox.width / frameBox.height <= 9 / 16 + 0.003 && frameBox.width / frameBox.height >= 9 / 19.6, 'Рамка — портрет от 9:16 до 9:19.5');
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

    // 4. П5–П6: «Взгляд сквозь морок» -> «Чужая печать» -> выбор героя (этап 5: двор вместо интерьера)
    const W = () => window.__koldovstvoV2;
    const tapAt = async (pt) => page.touchscreen.tap(frameBox.x + frameBox.width * pt.x / 540, frameBox.y + frameBox.width * pt.y / 540);
    const propPt = async (id, dy = -30) => {
      // Двор — часть большой карты: подводим героя, чтобы предмет был в кадре
      const near = await page.evaluate((pid) => {
        const sc = window.__koldovstvoV2.game.scene.getScenes(true)[0];
        const p = sc.stage.props.find((x) => x.id === pid && !x.removed);
        if (!p || !sc.stage.placeHero || sc.sys.settings.key !== 'MapScene') return false;
        const cam = sc.cameras.main;
        const sx = p.x - cam.scrollX;
        const sy = p.y - cam.scrollY;
        if (sx > 60 && sx < 480 && sy > 200 && sy < 760) return false;
        sc.stage.placeHero(p.x, p.y + 140);
        return true;
      }, id);
      if (near) await page.waitForTimeout(500);
      return page.evaluate(([pid, d]) => {
        const sc = window.__koldovstvoV2.game.scene.getScenes(true)[0];
        const p = sc.stage.props.find((x) => x.id === pid && !x.removed);
        if (!p) return null;
        return { x: p.x - sc.cameras.main.scrollX, y: p.y - sc.cameras.main.scrollY + d };
      }, [id, dy]);
    };
    const tapProp = async (id, dy) => {
      await page.waitForFunction((pid) => {
        const sc = window.__koldovstvoV2.game.scene.getScenes(true)[0];
        return sc?.stage?.props?.some((x) => x.id === pid && !x.removed);
      }, id, { timeout: 6000 }).catch(() => {});
      const pt = await propPt(id, dy);
      assert.ok(pt, `нет предмета ${id}`);
      await tapAt(pt);
    };
    const flag = (f) => page.waitForFunction((x) => window.__koldovstvoV2.state.data.story.flags[x], f, { timeout: 8000 });
    const closeDlg = async () => { const b = page.locator('[data-act="dlg-close"]'); if (await b.count()) await b.click().catch(() => {}); };
    const hubReady = () => page.waitForFunction(() => ['HubScene', 'MapScene'].some((k) => window.__koldovstvoV2.game.scene.isActive(k)) && window.__koldovstvoV2.game.scene.getScenes(true)[0].stage, null, { timeout: 6000 });

    await page.waitForFunction(() => ['HubScene', 'MapScene'].some((k) => window.__koldovstvoV2?.game?.scene?.isActive(k)), null, { timeout: 5000 });
    await page.click('[data-act="sight"]');
    await page.waitForSelector('[data-act="dlg-cta"]', { timeout: 4000 });
    const sealText = await page.textContent('.v2-dialogue-text');
    assert.ok(sealText.includes('Печать изнутри'), `Ожидалась реплика о печати: ${sealText}`);
    await page.click('[data-act="dlg-cta"]');
    await page.waitForSelector('[data-pick-hero="warlock"]', { timeout: 5000 });
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '03a_hero_choice.png') });
    await page.click('[data-pick-hero="warlock"]');
    assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.data.heroGender), 'warlock', 'Выбор героя сохраняется');
    await hubReady();
    await page.waitForSelector('.v2-next-count', { timeout: 5000 });
    assert.match(await page.locator('.v2-next-count').innerText(), /6\/9/, 'Пролог: шаг 7 из 9');
    assert.equal(await page.locator('[data-act="open-arena"], [data-act="open-shop"], [data-act="open-trigger-offer"]').count(), 0, 'Во время пролога нет Арены, Магазина и акций');
    console.log('  ✓ П5–П6: Взгляд -> печать изнутри -> выбор героя, двор Хижины');

    // 5. П7: колодец проступает из-под снега -> выбор одного из трёх редких
    await closeDlg();
    await tapProp('yard_well');
    await page.waitForSelector('[data-well-pick="fam_snow_ermine"]', { timeout: 8000 });
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '03b_well_choice.png') });
    await page.click('[data-well-pick="fam_snow_ermine"]');
    assert.match(await page.getByRole('dialog', { name: /Новый спутник/ }).innerText(), /Горностай/);
    await page.click('[data-act="reveal-take"]');
    await flag('well_chosen');
    assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_snow_ermine.unlocked), true);
    console.log('  ✓ П7: Лунный колодец — выбран один из трёх редких');

    // 6. П8: первая варка в 6 шагов
    await hubReady();
    await closeDlg();
    await tapProp('yard_book');
    await page.waitForSelector('.v2-recipe', { timeout: 6000 });
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '03c_recipe.png') });
    await page.click('.v2-recipe');
    await hubReady();
    await closeDlg();
    await tapProp('yard_herb_1', -10);
    await flag('brew_herb_1');
    await page.waitForTimeout(300);
    await tapProp('yard_herb_2', -10);
    await flag('brew_herb_2');
    await flag('brew_cauldron'); // сугроб тает сам
    await hubReady();
    await closeDlg();
    const cauldron = await propPt('yard_cauldron', 0);
    await page.waitForTimeout(300);
    await tapAt({ x: cauldron.x + 90, y: cauldron.y - 70 });
    await page.waitForTimeout(250);
    await tapAt({ x: cauldron.x + 160, y: cauldron.y - 50 });
    await flag('brew_herbs_in');
    await hubReady();
    await page.waitForTimeout(400);
    const c = await propPt('yard_cauldron', 0);
    const ch = await page.evaluate(() => window.__koldovstvoV2.game.scene.getScenes(true)[0].stage.props.find((p) => p.id === 'yard_cauldron').dh);
    const cx = frameBox.x + frameBox.width * c.x / 540;
    const cy = frameBox.y + frameBox.width * (c.y - ch * 0.55) / 540;
    const r = frameBox.width * 40 / 540;
    await page.mouse.move(cx + r, cy);
    await page.mouse.down();
    for (let i = 0; i < 90; i++) {
      const a = (i / 12) * Math.PI;
      await page.mouse.move(cx + r * Math.cos(a), cy + r * Math.sin(a));
      await page.waitForTimeout(40);
      if (await page.evaluate(() => window.__koldovstvoV2.state.data.story.flags.brew_stirred)) break;
    }
    await page.mouse.up();
    await flag('brew_stirred');
    await hubReady();
    await page.waitForTimeout(1100);
    await tapProp('yard_vial', -20);
    await flag('brew_done');
    assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.itemQty('det_warmth')), 1, 'Отвар тепла в сумке');
    console.log('  ✓ П8: Книга -> 2 травы -> котёл из-под инея -> травы в котёл -> помешать -> склянка');

    // 7. П9: Тихон стучит в калитку -> деревня -> улика в печи
    await hubReady();
    await page.waitForTimeout(300);
    await tapProp('yard_tikhon', -40);
    await page.waitForSelector('[data-act="dlg-cta"]', { timeout: 6000 });
    assert.match(await page.textContent('.v2-dialogue-text'), /Помоги, ведун!/, 'Реплика в форме колдуна');
    await page.click('[data-act="dlg-cta"]');
    await flag('tikhon_knocked');
    await hubReady();
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '04_yard_home.png') });
    await page.click('[data-act="next-goal"]');
    await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('MapScene'), null, { timeout: 6000 });
    await page.waitForTimeout(300);
    await closeDlg();
    await tapProp('baker_oven', -20);
    await page.waitForTimeout(1500);
    await closeDlg();
    await page.click('[data-act="sight"]');
    await page.waitForFunction(() => window.__koldovstvoV2.state.data.story.clues.includes('clue_frost_in_oven'), null, { timeout: 6000 });
    await page.waitForTimeout(1400); // деревня перерисовывается после улики
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, '05_village_clue.png') });
    await page.getByRole('button', { name: 'Книга Ясны', exact: true }).tap();
    await page.click('[data-book-tab="cases"]');
    assert.equal(await page.locator('.v2-clue.is-found').count(), 1, 'Улика 1 из 3 в деле пекаря');
    await page.click('[data-act="close-modal"]');
    console.log('  ✓ П9: Тихон -> деревня -> иней в горячей печи (улика 1 из 3)');

    await page.goto(`http://127.0.0.1:${port}/v2.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__koldovstvoV2?.game?.scene?.isActive('MapScene'), null, { timeout: 12000 });
    assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_snow_ermine.unlocked), true, 'Вход без reset сохраняет прогресс');

    assert.deepEqual(failed404, [], `Обнаружены 404 ассеты: ${failed404.join(', ')}`);
    assert.deepEqual(errors, [], `Обнаружены ошибки браузера: ${errors.join('; ')}`);
    console.log('\n✓ E2E браузерная проверка Спринта 2 (390×844) полностью пройдена без ошибок!');
  } catch (err) {
    if (SHOT_DIR) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: path.join(SHOT_DIR, 'zz_failure.png') }).catch(() => {});
    throw err;
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('✗ E2E провал:', err);
  process.exit(1);
});
