#!/usr/bin/env node
/**
 * tests/e2e/next-bag.mjs — новая версия, этап 5: вещи и валюты.
 * Кнопка «Сумка» открывает окно: место и рост сумки, кошелёк из шести валют («откуда» и «на что»), вещи по группам,
 * вещь касанием («Выбросить» — со вторым касанием), расширение за сапфиры. Сундук — только дома (и через сундук в доме),
 * «Разложить всё в сундук». Трофеи — на полке. Полная сумка: после боя «Сумка полна — не влезло…».
 * Проверяется на 390×844 и 360×640.
 *   npm run build && node tests/e2e/next-bag.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

const ui = (page) => page.locator('#v2-ui');

async function fits(page, sel) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { ok: false, why: 'нет элемента' };
    const r = el.getBoundingClientRect();
    const page = el.querySelector('.v2-book-page');
    return { ok: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && (!page || page.scrollWidth <= page.clientWidth + 1), why: `${Math.round(r.left)}..${Math.round(r.right)} × ${Math.round(r.top)}..${Math.round(r.bottom)} в ${innerWidth}×${innerHeight}` };
  }, sel);
}

async function run(viewport, tag) {
  await withNextBrowser(async ({ page, open, shot }) => {
    await open('?reset&skipmenu');
    await skipPrologue(page);   // этап 8: пролог проверяет next-prologue.mjs
    await page.evaluate(() => window.__witch.state.markEvent('prologue_seen'));
    await page.waitForTimeout(800);
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); if (u.dlg) u.closeDialogue(true); });
    await page.evaluate(() => {
      const g = window.__witch.game;
      g.addItem('lunar_herb', 6); g.addItem('glow_mushroom', 2); g.addItem('loot_moth_wing', 3); g.addItem('loot_thorn_knot', 1);
      g.addItem('elixir_mana', 1); g.addItem('elixir_life', 1); g.addItem('baker_ember', 1);
      g.data.sapphires = 320;
      g._emit('test_seed');
    });

    // «Сумка» в доке открывает окно Сумки
    await page.evaluate(() => window.__game.scene.getScene('UIScene').buttons.bag.bg.emit('pointerdown'));
    await page.locator('.nx-bag').waitFor({ timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__witch.modalOpen), true, 'Сумка останавливает ввод в мире');
    const head = await page.locator('.nx-bag .v2-book-title').innerText();
    assert.match(head, /Сумка/);
    assert.match(head, /\d+ \/ 100 мест/);
    const tabs = await page.locator('[data-bag-page]').evaluateAll((els) => els.map((e) => e.dataset.bagPage));
    assert.deepEqual(tabs, ['bag', 'chest', 'trophies']);
    assert.equal(await page.locator('[data-bag-wallet]').count(), 6, 'кошелёк — шесть валют');
    const groups = await page.locator('.nx-group h3').allInnerTexts();
    assert.ok(groups.includes('Травы и материалы') && groups.includes('Зелья') && groups.includes('Добыча'), `группы: ${groups.join(', ')}`);
    assert.ok(groups.some((g) => /Сюжетные вещи/.test(g)), 'сюжетные вещи — отдельно, места не занимают');
    let fit = await fits(page, '.nx-bag');
    assert.ok(fit.ok, `Сумка в экране: ${fit.why}`);
    await shot(`next-bag-${tag}`);
    console.log(`  ✓ [${tag}] «Сумка»: место, три закладки, кошелёк из шести валют, вещи по группам`);

    // кошелёк: касание валюты — откуда берётся и на что идёт
    await page.locator('[data-bag-wallet="wellSongs"]').click();
    const card = await page.locator('.nx-coin-card').innerText();
    assert.match(card, /Песни колодца/);
    assert.match(card, /Откуда:/);
    assert.match(card, /На что:/);
    console.log(`  ✓ [${tag}] валюта касанием: откуда и на что`);

    // вещь касанием: подсказка, количество, «Выбросить» — только со второго касания
    await page.locator('[data-bag-item="loot_moth_wing"]').click();
    await page.locator('[data-bag-panel]').waitFor({ timeout: 3000 });
    assert.match(await page.locator('[data-bag-panel]').innerText(), /Фрол купит/);
    await page.locator('[data-bag-qty="1"]').click();
    await page.locator('[data-bag-do="discard"]').click();
    assert.equal(await page.evaluate(() => window.__witch.game.bagQty('loot_moth_wing')), 3, 'первое касание только спрашивает');
    assert.match(await page.locator('[data-bag-do="discard"]').innerText(), /Точно/);
    await shot(`next-bag-item-${tag}`);
    await page.locator('[data-bag-do="discard"]').click();
    assert.equal(await page.evaluate(() => window.__witch.game.bagQty('loot_moth_wing')), 1, 'выброшено ×2');
    console.log(`  ✓ [${tag}] вещь касанием: подсказка, сколько, «Выбросить» со второго касания`);

    // мана мира: «Выпить» у Лунного эликсира
    await page.locator('[data-bag-item="elixir_mana"]').click();
    assert.equal(await page.locator('[data-bag-do="drink"]').count(), 1, 'у эликсира маны есть «Выпить»');
    await page.locator('[data-bag-item="elixir_life"]').click();
    assert.equal(await page.locator('[data-bag-do="drink"]').count(), 0, 'настой жизни — для боя, «Выпить» нет');
    assert.match(await page.locator('[data-bag-panel]').innerText(), /весь отряд/);

    // +50 мест за 300 сапфиров
    await page.locator('[data-bag-expand]').click();
    const grown = await page.evaluate(() => ({ cap: window.__witch.game.bagCapacity(), saph: window.__witch.game.data.sapphires }));
    assert.deepEqual(grown, { cap: 150, saph: 20 });
    assert.match(await page.locator('.nx-bag .v2-book-title').innerText(), /\/ 150 мест/);
    console.log(`  ✓ [${tag}] сумка выросла на 50 мест за 300 сапфиров`);

    // Сундук дома: «Разложить всё», зелья в дорогу остаются
    const home = await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').zone?.id);
    assert.equal(home, 'A', 'героиня начинает дома');
    await page.evaluate(() => { const g = window.__witch.game; g.data.combatPotions = ['elixir_life']; });
    await page.locator('[data-bag-page="chest"]').click();
    await page.locator('.nx-bag[data-bag-tab="chest"]').waitFor({ timeout: 3000 });
    await page.locator('[data-bag-put-all]').click();
    const after = await page.evaluate(() => ({ herb: window.__witch.game.bagQty('lunar_herb'), chest: window.__witch.game.data.chest.lunar_herb, life: window.__witch.game.bagQty('elixir_life') }));
    assert.equal(after.herb, 0);
    assert.ok(after.chest >= 6);
    assert.equal(after.life, 1, 'зелье, взятое в бой, осталось в сумке');
    assert.ok(await page.locator('[data-bag-where="chest"]').count() >= 3, 'в сундуке видно разложенное');
    fit = await fits(page, '.nx-bag');
    assert.ok(fit.ok, `Сундук в экране: ${fit.why}`);
    await shot(`next-bag-chest-${tag}`);
    // достать обратно
    await page.locator('[data-bag-item="lunar_herb"][data-bag-where="chest"]').click();
    await page.locator('[data-bag-do="take"]').click();
    assert.equal(await page.evaluate(() => window.__witch.game.bagQty('lunar_herb')), 1);
    console.log(`  ✓ [${tag}] сундук дома: «Разложить всё» (зелье в дорогу осталось), достать обратно`);

    // Трофеи: полка растит сундук
    await page.evaluate(() => { const g = window.__witch.game; g.addTrophy('trophy_amber_claw'); g._emit('test_trophy'); });
    await page.locator('[data-bag-page="trophies"]').click();
    const trophies = await page.locator('.nx-bag-page').innerText();
    assert.match(trophies, /Янтарный коготь/);
    assert.match(trophies, /\+20/);
    assert.match(trophies, /Варфоломей/);
    await shot(`next-bag-trophies-${tag}`);
    await page.locator('.nx-bag [data-act="close-modal"]').click();
    await page.waitForFunction(() => !document.querySelector('.nx-bag') && !window.__witch.modalOpen, null, { timeout: 3000 });
    console.log(`  ✓ [${tag}] трофей на полке: сундук +20 мест`);

    // сундук в доме открывает «Сундук» (первая находка — как раньше)
    await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === 'house_trunk').interact());
    await page.waitForFunction(() => window.__witch.state.data.worldObjects?.house_trunk?.state === 'looted', null, { timeout: 5000 });
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === 'house_trunk').interact());
    await page.locator('.nx-bag[data-bag-tab="chest"]').waitFor({ timeout: 3000 });
    await page.locator('.nx-bag [data-act="close-modal"]').click();
    await page.waitForFunction(() => !window.__witch.modalOpen, null, { timeout: 3000 });
    console.log(`  ✓ [${tag}] сундук в Хижине открывает «Сундук»`);

    // вдали от дома сундука нет
    await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); s.player.setPosition(1500, 4300); });
    await page.waitForFunction(() => window.__game.scene.getScene('ExplorationScene').zone?.id !== 'A', null, { timeout: 3000 });
    await page.keyboard.press('b');
    await page.locator('.nx-bag').waitFor({ timeout: 3000 });
    assert.equal(await page.locator('[data-bag-put-all]').count(), 0, 'в пути «Разложить всё» нет');
    await page.locator('[data-bag-page="chest"]').click();
    assert.match(await page.locator('.nx-bag-page').innerText(), /Сундук стоит дома/);
    await page.locator('.nx-bag [data-act="close-modal"]').click();
    await page.waitForFunction(() => !window.__witch.modalOpen, null, { timeout: 3000 });
    console.log(`  ✓ [${tag}] в пути: клавиша B открывает Сумку, сундук — только дома`);

    // Полная сумка: бой, «Победа!» и «Сумка полна — не влезло»
    await page.evaluate(() => { const g = window.__witch.game; g.addItem('glow_mushroom', g.bagFree()); g._emit('test_fill'); });
    assert.equal(await page.evaluate(() => window.__witch.game.bagFree()), 0);
    await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); s.startCombat(s.enemies.find((e) => e.id === 'g1a_group_1')); });   // этап 7: кошмары первого участка Поляны 1
    await page.waitForFunction(() => window.__game.scene.isActive('CombatScene'), null, { timeout: 20000 });
    await ui(page).locator('text=В бой!').waitFor({ timeout: 15000 });
    await ui(page).locator('text=В бой!').click();
    await page.waitForFunction(() => { const cs = window.__game.scene.getScene('CombatScene'); return cs?.engine && !cs.paused; }, null, { timeout: 15000 });
    await page.evaluate(() => {
      const cs = window.__game.scene.getScene('CombatScene');
      for (let n = 0; !cs.engine.finished && n < 20000; n++) {
        const c = cs.engine.pendingCard;
        if (c) { cs.engine.chooseCard((c.options.find((o) => o.risk === 'safe') || c.options[0]).id); cs.cardShown = false; }
        cs.engine.step();
      }
    });
    await ui(page).locator('text=Победа!').waitFor({ timeout: 10000 });
    const lost = await page.locator('.nx-lost-line').innerText();
    assert.match(lost, /Сумка полна/);
    assert.match(lost, /не влезло/);
    assert.equal(await page.evaluate(() => window.__witch.game.bagFree()), 0, 'сверх места ничего не легло');
    fit = await fits(page, '.nx-lost-line');
    assert.ok(fit.ok, `строка «Сумка полна» в экране: ${fit.why}`);
    await shot(`next-bag-full-victory-${tag}`);
    await ui(page).locator('button', { hasText: 'Продолжить' }).click();
    await page.waitForFunction(() => window.__game.scene.isActive('ExplorationScene') && window.__game.scene.isActive('UIScene'), null, { timeout: 10000 });
    console.log(`  ✓ [${tag}] полная сумка: «Победа!» и «Сумка полна — не влезло…»`);
  }, { viewport });
}

await run({ width: 390, height: 844 }, '390');
await run({ width: 360, height: 640 }, '360');
console.log('\n✓ Этап 5: вещи и валюты');
