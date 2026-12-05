#!/usr/bin/env node
/**
 * tests/e2e/v2-combat.mjs — браузерная проверка читаемого боя v2 (390×844, сборка dist/v2.html).
 *
 *   1) Поляна 2 (Барсук + Спорик): над врагом появляется намерение с отсчётом, пас спутника
 *      ставит метку, под врагом с готовой реакцией загорается кольцо, на кнопке — её название;
 *   2) Огонь по помеченной цели даёт реакцию, бой доигрывается автобоем, итог показывает разбор
 *      реакций и подтверждённую сверку повтора;
 *   3) Поражение слабым отрядом на Поляне 4: подсказка выбрана по ходу боя из defeatSmartHints;
 *   4) Разовая подсказка о намерениях сохраняется и во втором бою не повторяется;
 *   5) 0 ошибок консоли и 0 ответов 4xx.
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
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/content.config.json'), 'utf8'));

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

/** Переводит сохранение в «после обустройства» и запускает бой на поляне. */
async function startFight(page, { gladeId, familiars, spells, heroStage = 3 }) {
  await page.evaluate(({ gladeId, familiars, spells, heroStage }) => {
    const v = window.__koldovstvoV2;
    const gs = v.state;
    if (gs.data.onboardingStep < 4) {
      gs.completeRescueBadger();
      gs.completeTutorialCombat();
      gs.completeInspectAlienSeal();
      gs.enterHubInterior();
    }
    gs.data.heroChosen = true;
    Object.assign(gs.data.habitChecklist, { firstSummon: true, firstCauldron: true, firstHeroAtk: true });
    for (const f of familiars) gs.data.units[f].unlocked = true;
    gs.data.squadSlots = familiars.slice(0, 3);
    gs.data.squadFamiliarCap = 3;
    gs.data.heroAtkStage = heroStage;
    for (const s of spells) if (!gs.data.unlockedSpells.includes(s)) gs.data.unlockedSpells.push(s);
    gs.data.activeSpells = spells.slice(0, 2);
    const active = v.game.scene.getScenes(true)[0];
    active.scene.start('CombatScene', { mode: 'glade', gladeId, title: 'Проверка боя', prepDone: true });
  }, { gladeId, familiars, spells, heroStage });
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('CombatScene'), null, { timeout: 8000 });
}

const sceneState = (page) => page.evaluate(() => {
  const sc = window.__koldovstvoV2.game.scene.getScene('CombatScene');
  return {
    intents: sc.enemyViews.filter((v) => v.intentBg.visible).map((v) => ({ id: v.unit.id, text: v.intentText.text })),
    rxRings: sc.enemyViews.filter((v) => v.rxRing.visible).map((v) => v.idx),
    passes: sc.engine.events.filter((e) => e.type === 'pass').length,
    tagged: sc.enemyViews.filter((v) => v.tagSlots.some((t) => t.bg.visible)).length,
    sparks: sc.engine.playerSparks,
    finished: sc.engine.finished,
  };
});

async function run() {
  assert.ok(fs.existsSync(path.join(DIST, 'v2.html')), 'Сначала выполните npm run build');
  if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });
  const { server, port } = await startStaticServer(DIST);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader'] });
  const errors = [];
  const failed = [];

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) failed.push(`${r.status()} ${r.url()}`); });

    await page.goto(`http://127.0.0.1:${port}/v2.html?reset`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => ['HubScene', 'MapScene'].some((k) => window.__koldovstvoV2?.game?.scene?.isActive(k)), null, { timeout: 12000 });

    // 1. Поляна 2: намерение -> пас -> кольцо реакции
    await startFight(page, { gladeId: 'glade_2', familiars: ['fam_badger', 'fam_hedgehog'], spells: ['spell_fire'] });
    await page.waitForFunction(() => window.__koldovstvoV2.game.scene.getScene('CombatScene').enemyViews.some((v) => v.intentBg.visible), null, { timeout: 9000 });
    let st = await sceneState(page);
    assert.ok(st.intents.some((i) => /^\d+\.\d$|^!$/.test(i.text)), `Намерение показывает отсчёт: ${JSON.stringify(st.intents)}`);
    await page.waitForSelector('[data-ref="coach"]:not([hidden])', { timeout: 3000 });
    assert.equal(await page.textContent('[data-ref="coach"]'), content.combatView.firstFightTip, 'Разовая подсказка о намерениях');
    assert.ok(await page.locator('.v2-fam-pass').count() >= 2, 'На карточках спутников видна их метка');
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'c1_intent.png') });
    console.log('  ✓ Намерение врага с отсчётом и разовая подсказка');

    await page.waitForFunction(() => {
      const sc = window.__koldovstvoV2.game.scene.getScene('CombatScene');
      return sc.enemyViews.some((v) => v.rxRing.visible) && sc.engine.playerSparks >= 1;
    }, null, { timeout: 12000 });
    st = await sceneState(page);
    assert.ok(st.passes >= 1 && st.tagged >= 1, `Пас поставил метку: ${JSON.stringify(st)}`);
    // Наводимся на врага с кольцом реакции и проверяем подсказку на кнопке
    await page.evaluate(() => {
      const sc = window.__koldovstvoV2.game.scene.getScene('CombatScene');
      sc.selectedEnemyIdx = sc.enemyViews.find((v) => v.rxRing.visible).idx;
    });
    await page.waitForFunction(() => document.querySelector('[data-spell="spell_fire"] .rx-tag')?.style.display !== 'none', null, { timeout: 2000 });
    const rxName = (await page.textContent('[data-spell="spell_fire"] .rx-tag')).replace('!', '');
    assert.ok(['Добивание', 'Выжигание'].includes(rxName), `На кнопке — реакция по цели: ${rxName}`);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'c2_reaction_ready.png') });
    const before = await page.evaluate(() => window.__koldovstvoV2.game.scene.getScene('CombatScene').engine.stats.reactionsTriggered);
    await page.click('[data-spell="spell_fire"]');
    await page.waitForFunction((n) => window.__koldovstvoV2.game.scene.getScene('CombatScene').engine.stats.reactionsTriggered > n, before, { timeout: 3000 });
    console.log(`  ✓ Пас спутника -> кольцо реакции -> «${rxName}» по выбранной цели`);

    // 2. Доигрываем автобоем, проверяем разбор
    await autoOn(page); // в сюжетных боях «Кот решает» нет (дизайн 11.5) — включаем автобой напрямую
    await page.click('[data-act="toggle-speed"]');
    await page.waitForSelector('[data-act="combat-continue"]', { timeout: 60000 });
    assert.equal(await page.getAttribute('[data-replay]', 'data-replay'), 'verified', 'Сверка повтора совпала');
    const chips = await page.locator('.v2-rx-chip').allTextContents();
    assert.ok(chips.some((c) => c.includes(rxName)), `В итоге есть разбор реакций: ${chips.join(' | ')}`);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'c3_result.png') });
    await page.click('[data-act="combat-continue"]');
    console.log(`  ✓ Итог боя: ${chips.join(', ')}; повтор подтверждён`);

    // 3. Поражение: подсказка по ходу боя
    await page.waitForFunction(() => !window.__koldovstvoV2.game.scene.isActive('CombatScene'), null, { timeout: 5000 });
    await startFight(page, { gladeId: 'glade_4', familiars: ['fam_badger'], spells: ['spell_fire'], heroStage: 1 });
    const tipShownAgain = await page.evaluate(() => new Promise((res) => setTimeout(() => {
      res(window.__koldovstvoV2.game.scene.getScene('CombatScene').coachFlashText);
    }, 3500)));
    assert.equal(tipShownAgain, null, 'Подсказка о намерениях показывается один раз за игру');
    await autoOn(page); // в сюжетных боях «Кот решает» нет (дизайн 11.5) — включаем автобой напрямую
    await page.click('[data-act="toggle-speed"]');
    await page.waitForSelector('[data-act="combat-retry"]', { timeout: 90000 });
    const modal = await page.textContent('.v2-modal');
    assert.ok(modal.includes('Поражение'), 'Слабый отряд проигрывает');
    const hintTexts = content.defeatSmartHints.map((h) => h.text.split('{')[0].slice(0, 24));
    assert.ok(hintTexts.some((h) => modal.includes(h)) || modal.includes('Реванш'), `Подсказка из defeatSmartHints: ${modal}`);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'c4_defeat.png') });
    console.log('  ✓ Поражение: подсказка выбрана по ходу боя');

    assert.deepEqual(failed, [], `Ответы 4xx: ${failed.join(', ')}`);
    assert.deepEqual(errors, [], `Ошибки браузера: ${errors.join('; ')}`);
    console.log('\n✓ Браузерная проверка читаемого боя v2 пройдена.');
  } finally {
    await browser.close();
    server.close();
  }
}

async function autoOn(page) {
  await page.evaluate(() => {
    const sc = window.__koldovstvoV2.game.scene.getScene('CombatScene');
    sc.autoEnabled = true;
    sc.engine.controlMode = 'auto';
  });
}

run().catch((err) => {
  console.error('✗ E2E боя провален:', err);
  process.exit(1);
});
