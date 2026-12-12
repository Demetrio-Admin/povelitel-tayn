#!/usr/bin/env node
/**
 * tests/e2e/next-journal.mjs — новая версия, этап 4: Книга и журнал.
 * Справа вверху только «Книга» и «Карта»; Книга — одно окно с закладками, первая — «Журнал»: строка кота, цель одной
 * строкой, «Подробнее» раскрывает полный текст, «Показать путь» закрывает Книгу и включает стрелку к цели. Без дела
 * игра не подталкивает: ни подсказок, ни стрелки сама. «Новая цель» — уведомление голосом кота. Карта — «Домой».
 * Проверяется на 390×844 и 360×640.
 *   npm run build && node tests/e2e/next-journal.mjs
 */
import assert from 'node:assert/strict';
import { WORLD } from '../../src/next/config/world.layout.js';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

async function run(viewport, tag) {
  await withNextBrowser(async ({ page, open, shot }) => {
    await open('?reset&skipmenu');
    await skipPrologue(page);   // этап 8: пролог проверяет next-prologue.mjs
    // вступление Мирры не проверяем: пусть оно уже было (иначе она заговорит посреди проверки)
    await page.evaluate(() => window.__witch.state.markEvent('prologue_seen'));
    await page.waitForTimeout(800);
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); if (u.dlg) u.closeDialogue(true); });

    // Колонка справа: Книга и Карта, меню нет
    const side = await page.evaluate(() => {
      const u = window.__game.scene.getScene('UIScene');
      return { book: u.bookBtn?.text.text, map: u.mapBtn?.text.text, menu: typeof u.openMenu };
    });
    assert.deepEqual([side.book, side.map], ['Книга', 'Карта']);
    assert.equal(side.menu, 'undefined', 'меню 3×2 убрано');
    console.log(`  ✓ [${tag}] справа только «Книга» и «Карта»`);

    // Без дела игра не подталкивает: ни подсказки, ни стрелки после долгого простоя
    await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); for (let i = 0; i < 40; i++) s.updateGuidance(10); });
    const idle = await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); return { hint: u.hintPlate?.visible, pointer: u.pointer?.visible }; });
    assert.equal(idle.hint, false, 'подсказки «если застряли» нет');
    assert.equal(idle.pointer, false, 'стрелка сама не появляется');
    console.log(`  ✓ [${tag}] 400 секунд без дела — ни подсказки, ни стрелки`);

    // Горан дал поручение (как после разговора с ним) — оно появится в Журнале
    await page.evaluate(() => window.__witch.log.accept('sq_hunter'));
    // Книга → «Журнал»: кот, главная цель, «Подробнее», «Показать путь»
    await page.evaluate(() => window.__game.scene.getScene('UIScene').bookBtn.hit.emit('pointerdown'));
    await page.locator('.nx-goal.is-main').waitFor({ timeout: 5000 });
    const head = await page.locator('.v2-book-title').innerText();
    assert.match(head, /Книга Ясны/);
    assert.match(head, /Журнал/);
    assert.match(await page.locator('.nx-cat-line').innerText(), /Варфоломей/);
    const goal = await page.locator('.nx-goal.is-main').innerText();
    assert.match(goal, /Главная цель/i);
    assert.ok(!(await page.locator('.nx-goal.is-main .nx-goal-more').count()), 'полный текст свёрнут');
    const tabs = await page.locator('.v2-book-tab').evaluateAll((els) => els.map((e) => e.dataset.bookTab));
    assert.equal(tabs[0], 'journal');
    assert.ok(tabs.includes('powers') && tabs.includes('familiars') && tabs.includes('settings'), `закладки: ${tabs.join(', ')}`);
    await shot(`next-journal-book-${tag}`);
    await page.locator('.nx-goal.is-main [data-goal-more]').click();
    await page.locator('.nx-goal.is-main .nx-goal-more').waitFor({ timeout: 3000 });
    assert.match(await page.locator('.nx-goal.is-main .nx-goal-more').innerText(), /Советы|Что нужно/);
    await shot(`next-journal-more-${tag}`);
    console.log(`  ✓ [${tag}] Книга открылась на «Журнале»: кот, цель одной строкой, «Подробнее» раскрывает советы`);
    // закладки помещаются в ширину Книги
    const tabsFit = await page.evaluate(() => {
      const nav = document.querySelector('.v2-book-tabs').getBoundingClientRect();
      return [...document.querySelectorAll('.v2-book-tab')].every((t) => { const r = t.getBoundingClientRect(); return r.left >= nav.left - 1 && r.right <= nav.right + 1; });
    });
    assert.ok(tabsFit, 'закладки Книги помещаются');

    const sideCard = await page.locator('.nx-goal[data-goal="side:sq_hunter"]').innerText();
    assert.match(sideCard, /Горан/);
    await page.locator('.nx-goal[data-goal="side:sq_hunter"] [data-goal-path]').click();
    await page.waitForFunction(() => !window.__nextUi.modal && !window.__witch.modalOpen, null, { timeout: 3000 });
    assert.equal(await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').path?.goalId), 'side:sq_hunter', '«Показать путь» включил путь');
    // зверь далеко на тропе — у края экрана стрелка с расстоянием
    await page.waitForFunction(() => window.__game.scene.getScene('UIScene').pointer.visible, null, { timeout: 4000 });
    console.log(`  ✓ [${tag}] «Показать путь»: Книга закрылась, у края экрана стрелка к цели`);
    await shot(`next-journal-path-${tag}`);

    // «Новая цель» — голосом кота
    await page.evaluate(() => window.__game.scene.getScene('UIScene').showGoalBanner('Дойти до Лунного алтаря'));
    const banner = await page.evaluate(() => {
      const b = window.__game.scene.getScene('UIScene').goalBanner;
      return { text: b?.bannerText, cat: !!b?.list?.some((o) => o.texture?.key?.startsWith('portrait_cat_keeper')) };
    });
    assert.equal(banner.text, 'Дойти до Лунного алтаря');
    assert.ok(banner.cat, 'в уведомлении — портрет кота');
    console.log(`  ✓ [${tag}] «Новая цель» с портретом кота`);
    await shot(`next-journal-banner-${tag}`);

    // Карта: посмотреть и «Домой» (дома кнопки нет — сначала уходим в лес)
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.goalBanner?.destroy(); u.goalBanner = null; });
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.mapBtn.hit.emit('pointerdown'); });
    await page.waitForFunction(() => window.__game.scene.getScene('UIScene').modal?.opts?.worldMap, null, { timeout: 3000 });
    assert.ok(!(await page.evaluate(() => window.__game.scene.getScene('UIScene').modal.buttons.some((b) => b.label === 'Домой'))), 'дома «Домой» не нужна');
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(null); const s = window.__game.scene.getScene('ExplorationScene'); s.player.setPosition(1500, 4300); s.savePosition(); });
    await page.waitForFunction(() => {
      const s = window.__game.scene.getScene('ExplorationScene');
      return s.canAct() && s.zone?.id !== 'A' && !window.__game.scene.getScene('UIScene').modal;
    }, null, { timeout: 5000 });
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.mapBtn.hit.emit('pointerdown'); });
    await page.waitForFunction(() => window.__game.scene.getScene('UIScene').modal?.opts?.worldMap, null, { timeout: 3000 });
    const mapButtons = await page.evaluate(() => window.__game.scene.getScene('UIScene').modal.buttons.map((b) => b.label));
    assert.ok(mapButtons.includes('Домой'), `кнопки карты: ${mapButtons.join(', ')}`);
    await shot(`next-journal-map-${tag}`);
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(u.modal.buttons.find((b) => b.label === 'Домой')); });
    await page.waitForFunction((home) => {
      const s = window.__game.scene.getScene('ExplorationScene');
      const safe = window.__witch.state.data.safePoint;
      return s?.player && window.__game.scene.isActive('ExplorationScene') && s.canAct()
        && Math.hypot(s.player.x - home.x, s.player.y - home.y) < 80
        && s.zone?.id === 'A' && safe.x === s.zone.safePoint.x && safe.y === s.zone.safePoint.y;
    }, WORLD.playerStart, { timeout: 10000 });
    console.log(`  ✓ [${tag}] Карта → «Домой»: героиня дома`);

    // Esc без окон открывает Книгу; Настройки ведут в окно мира
    await page.waitForFunction(() => window.__game.scene.isActive('UIScene') && !window.__game.scene.getScene('UIScene').modal, null, { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.locator('.v2-book').waitFor({ timeout: 5000 });
    await page.locator('[data-book-tab="settings"]').click();
    await page.locator('[data-world-open="openSettings"]').click();
    await page.waitForFunction(() => window.__game.scene.getScene('UIScene').modal?.settings, null, { timeout: 3000 });
    console.log(`  ✓ [${tag}] Esc → Книга; «Настройки» → окно звука и подсказок`);
    // J — сразу Журнал
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(u.modal.buttons[0]); });
    await page.keyboard.press('j');
    await page.locator('.v2-book .nx-journal').waitFor({ timeout: 5000 });
    console.log(`  ✓ [${tag}] клавиша J открывает Журнал`);
  }, { viewport });
}

await run({ width: 390, height: 844 }, '390');
await run({ width: 360, height: 640 }, '360');
console.log('\n✓ Этап 4: Книга и журнал');
