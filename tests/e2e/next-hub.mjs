#!/usr/bin/env node
/**
 * tests/e2e/next-hub.mjs — новая версия, этап 6: Дом-хаб.
 * В Хижине после пролога (этап 8): печь с котом Варфоломеем (касание — одна строка кота), стол с картой (открывает
 * карту), Книга на пюпитре (открывает Книгу). Под инеем — полка трофеев и кровать: их не коснуться. Колодец во дворе
 * оттаял после Грибной тропы. У колодца проступает Селена, камера поднимает колодец над окном призыва: раз в день даром
 * (новый друг — свой показ, потом снова колодец), потом песня, сапфиры — со второго касания. Первый трофей — полка оттаивает, касание открывает «Трофеи» Сумки. Вдали от дома кот зовёт домой.
 * Проверяется на 390×844 и 360×640.
 *   npm run build && node tests/e2e/next-hub.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

const T = 45000;   // часы игры в безголовом браузере идут медленнее — ждём по условию, а не по времени

async function fits(page, sel) {
  // У шторки есть вступительный сдвиг на 40 px. Замеряем итоговое положение, не середину движения.
  if (sel === '.nx-well') await page.locator(sel).evaluate(el =>
    Promise.all(el.getAnimations().filter(a => a.animationName === 'nx-well-rise').map(a => a.finished)));
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { ok: false, why: 'нет элемента' };
    const r = el.getBoundingClientRect();
    return { ok: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && el.scrollWidth <= el.clientWidth + 1, why: `${Math.round(r.left)}..${Math.round(r.right)} × ${Math.round(r.top)}..${Math.round(r.bottom)} в ${innerWidth}×${innerHeight}` };
  }, sel);
}

const hubObj = (id) => `window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === '${id}')`;
const banner = (page) => page.evaluate(() => window.__game.scene.getScene('UIScene').goalBanner?.bannerText || '');
const dropBanner = (page) => page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.goalBanner?.destroy(); u.goalBanner = null; });
const moveTo = (page, x, y) => page.evaluate(([x, y]) => window.__game.scene.getScene('ExplorationScene').player.setPosition(x, y), [x, y]);

async function run(viewport, tag) {
  await withNextBrowser(async ({ page, open, shot }) => {
    await open('?reset&skipmenu');
    await skipPrologue(page);   // этап 8: пролог проверяет next-prologue.mjs
    await page.evaluate(() => {
      window.__witch.state.markEvent('prologue_seen');
      window.__witch.settings.set('hints', false);
      window.__witch.tutorial.hide();
      const u = window.__game.scene.getScene('UIScene'); if (u.dlg) u.closeDialogue(true);
    });
    await moveTo(page, 960, 5150);
    await page.waitForTimeout(800);

    // Хижина после пролога (этап 8): Книга прочитана, котёл варит; полка и кровать — под инеем, их не коснуться
    const st = await page.evaluate(() => {
      const s = window.__game.scene.getScene('ExplorationScene');
      const o = (id) => s.objects.find((x) => x.id === id);
      return {
        avail: Object.fromEntries(['magic_book', 'house_cauldron', 'hub_stove', 'hub_map', 'house_trunk', 'hub_trophies', 'hub_bed'].map((id) => [id, !!o(id)?.isAvailable()])),
        frozen: ['hub_trophies', 'hub_bed'].map((id) => o(id).frozen()),
        bedTint: o('hub_bed').sprite.isTinted, cat: !!o('hub_stove').cat?.visible,
        book: [o('magic_book').sprite.texture.key, o('magic_book').label], cauldron: o('house_cauldron').label,
      };
    });
    assert.deepEqual(st.avail, { magic_book: true, house_cauldron: true, hub_stove: true, hub_map: true, house_trunk: true, hub_trophies: false, hub_bed: false });
    assert.deepEqual(st.frozen, [true, true]);
    assert.ok(st.bedTint, 'кровать под инеем');
    assert.ok(st.cat, 'кот на печи');
    assert.deepEqual(st.book, ['prop_book_lectern', 'Книга']);
    assert.equal(st.cauldron, 'Варить', 'первая варка позади — котёл открывает рецепты');
    await moveTo(page, 735, 5150);   // рядом с кроватью
    await page.waitForTimeout(600);
    assert.notEqual(await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').interaction.focus?.id), 'hub_bed', 'кровать под инеем не в фокусе');
    await shot(`next-hub-house-${tag}`);
    console.log(`  ✓ [${tag}] Хижина: Книга на пюпитре, печь с котом, карта, котёл, сундук; полка и кровать — под инеем`);

    // кот на печи: одна строка с портретом настроения
    await page.evaluate(`${hubObj('hub_stove')}.interact()`);
    await page.waitForFunction(() => !!window.__game.scene.getScene('UIScene').goalBanner, null, { timeout: T });
    const catLine = await banner(page);
    assert.ok(catLine.length > 10, `кот сказал: ${catLine}`);
    assert.doesNotMatch(catLine, /мана течёт/, 'мана полная — кот не зовёт греться');
    await dropBanner(page);
    console.log(`  ✓ [${tag}] Кот Варфоломей на печи: «${catLine}»`);

    // стол с картой открывает карту края
    await page.evaluate(`${hubObj('hub_map')}.interact()`);
    await page.waitForFunction(() => window.__witch.modalOpen === true, null, { timeout: T });
    await shot(`next-hub-map-${tag}`);
    await page.evaluate(() => window.__game.scene.getScene('UIScene').closeModal());
    await page.waitForFunction(() => window.__witch.modalOpen === false, null, { timeout: T });
    console.log(`  ✓ [${tag}] Стол с картой открывает карту`);

    // Книга после рецепта первой варки открывает Книгу
    await page.evaluate(`${hubObj('magic_book')}.interact()`);
    await page.locator('.v2-book').waitFor({ timeout: T });
    await page.evaluate(() => window.__nextUi.closeModal());
    await page.waitForFunction(() => window.__witch.modalOpen === false, null, { timeout: T });
    console.log(`  ✓ [${tag}] Книга на пюпитре открывает Книгу`);

    // Отдельное состояние после Грибной тропы. Призыв не был шагом пролога.
    assert.equal(await page.evaluate(() => window.__witch.game.hubRevealed('well')), false);
    await page.evaluate(() => window.__witch.game.data.worldState.masteredGlades.push('glade_1', 'glade_2'));
    await moveTo(page, 1010, 4800);
    await page.waitForFunction(() => window.__witch.game.data.hub.revealed.well === true, null, { timeout: T });
    await page.waitForFunction(`${hubObj('hub_well')}.melting !== true`, null, { timeout: T });
    assert.equal(await page.evaluate(`${hubObj('hub_well')}.sprite.texture.key`), 'prop_moon_well');
    await page.waitForTimeout(400);
    await dropBanner(page);
    console.log(`  ✓ [${tag}] Колодец во дворе оттаял после Грибной тропы`);

    // Выбор можно осмотреть и сменить до подтверждения. Он не меняет шаг сюжета.
    const before = await page.evaluate(() => window.__witch.game.storyStep.id);
    await page.evaluate(`${hubObj('hub_well')}.interact()`);
    await page.locator('.v2-well-choice').waitFor({ timeout: T });
    assert.equal(await page.locator('[data-well-pick]').count(), 3);
    const choiceFit = await fits(page, '.v2-well-in');
    assert.ok(choiceFit.ok, choiceFit.why);
    await shot('next-hub-well-choice-' + tag);
    await page.locator('[data-well-pick]').nth(2).click();
    assert.equal(await page.evaluate(() => window.__witch.game.storyFlag('well_chosen')), false);
    await page.locator('[data-well-pick]').first().click();
    assert.equal(await page.locator('[data-well-pick][aria-pressed=true]').count(), 1);
    await page.locator('[data-well-confirm]').click();
    await page.locator('[data-act="reveal-take"]').click({ timeout: T });
    await page.waitForFunction(() => window.__witch.modalOpen === false, null, { timeout: T });
    assert.equal(await page.evaluate(() => window.__witch.game.data.squadSlots.length), 2);
    assert.equal(await page.evaluate(() => window.__witch.game.storyStep.id), before);
    await page.waitForTimeout(1000);
    await dropBanner(page);

    // у колодца: Селена, камера над окном, окно призыва
    await page.evaluate(`${hubObj('hub_well')}.interact()`);
    await page.locator('.nx-well').waitFor({ timeout: T });
    const well = await page.evaluate(() => {
      const s = window.__game.scene.getScene('ExplorationScene');
      const w = s.objects.find((o) => o.id === 'hub_well');
      return { selena: !!w.selena?.active, follow: !!s.cameras.main._follow, modal: window.__witch.modalOpen };
    });
    assert.deepEqual(well, { selena: true, follow: false, modal: true });
    assert.match(await page.locator('.nx-well-title').innerText(), /Лунный колодец/);
    assert.ok((await page.locator('[data-well-line]').innerText()).length > 10, 'Селена говорит строку');
    assert.match(await page.locator('[data-well-summon="1"]').innerText(), /Даром/, 'зверь из трёх выбран — дальше раз в день даром');
    let fit = await fits(page, '.nx-well');
    assert.ok(fit.ok, `окно колодца в экране: ${fit.why}`);
    // колодец виден над окном: его верх на экране выше шторки
    await page.waitForFunction(() => !window.__game.scene.getScene('ExplorationScene').cameras.main.panEffect.isRunning, null, { timeout: T });
    const vis = await page.evaluate(() => {
      const s = window.__game.scene.getScene('ExplorationScene');
      const w = s.objects.find((o) => o.id === 'hub_well');
      const cam = s.cameras.main;
      const canvas = window.__game.canvas.getBoundingClientRect();
      const k = canvas.height / cam.height;
      const top = (w.baseY - w.sprite.displayHeight - cam.worldView.y) * cam.zoom * k + canvas.top;
      const bottom = (w.baseY - cam.worldView.y) * cam.zoom * k + canvas.top;
      return { top, bottom, sheet: document.querySelector('.nx-well').getBoundingClientRect().top };
    });
    assert.ok(vis.top > 0 && vis.bottom < vis.sheet, `колодец над шторкой: ${Math.round(vis.top)}..${Math.round(vis.bottom)} при шторке с ${Math.round(vis.sheet)}`);
    await shot(`next-hub-well-${tag}`);
    console.log(`  ✓ [${tag}] У колодца: Селена, колодец над шторкой призыва, песни и сапфиры`);

    // раз в день — даром; новый друг получает свой показ, потом снова колодец
    await page.locator('[data-well-summon="1"]').click();
    if (await page.locator('.v2-summon-reveal').count()) { await shot(`next-hub-reveal-${tag}`); await page.locator('[data-act="reveal-take"]').click(); }
    await page.locator('.nx-well-drop').first().waitFor({ timeout: T });
    assert.equal(await page.evaluate(() => window.__witch.modalOpen), true, 'после отклика — снова колодец');
    assert.equal(await page.evaluate(() => window.__witch.game.data.altars.lunarPulls), 2, 'выбор + отклик');
    // песня колодца — второй отклик
    assert.match(await page.locator('[data-well-summon="1"]').innerText(), /1 песня/);
    await page.locator('[data-well-summon="1"]').click();
    if (await page.locator('[data-act="reveal-take"]').count()) await page.locator('[data-act="reveal-take"]').click();
    await page.waitForFunction(() => window.__witch.game.data.wellSongs === 0, null, { timeout: T });
    await page.locator('.nx-well').waitFor({ timeout: T });
    console.log(`  ✓ [${tag}] Раз в день даром, потом песня; новый друг — свой показ и снова колодец`);
    // без песен — сапфиры, со второго касания
    await page.evaluate(() => { const g = window.__witch.game; g.data.sapphires = 200; g._emit('t'); window.__nextUi.render(); });
    const one = page.locator('[data-well-summon="1"]');
    assert.match(await one.innerText(), /150 сапфиров/);
    await one.click();
    assert.match(await page.locator('[data-well-summon="1"]').innerText(), /Точно\?/);
    assert.equal(await page.evaluate(() => window.__witch.game.data.sapphires), 200, 'первое касание ничего не тратит');
    await shot(`next-hub-confirm-${tag}`);
    await page.locator('[data-well-summon="1"]').click();
    await page.waitForFunction(() => window.__witch.game.data.sapphires === 50, null, { timeout: T });
    if (await page.locator('[data-act="reveal-take"]').count()) await page.locator('[data-act="reveal-take"]').click();
    await page.locator('.nx-well').waitFor({ timeout: T });
    assert.equal(await page.locator('[data-well-summon="1"]').isDisabled(), true, 'нечем платить — кнопка спит');
    fit = await fits(page, '.nx-well');
    assert.ok(fit.ok, `окно колодца в экране: ${fit.why}`);
    console.log(`  ✓ [${tag}] Без песен — сапфиры, со второго касания; нечем — кнопка спит`);

    // отойти: касание мира над шторкой — камера возвращается к героине, Селена тает
    await page.locator('[data-well-close]').click();
    await page.waitForFunction(() => window.__witch.modalOpen === false, null, { timeout: T });
    await page.waitForFunction(() => !!window.__game.scene.getScene('ExplorationScene').cameras.main._follow, null, { timeout: T });
    assert.equal(await page.evaluate(`!!${hubObj('hub_well')}.selena`), false);
    console.log(`  ✓ [${tag}] Отошла от колодца: камера снова за героиней`);

    // первый трофей — полочка над печью оттаивает, касание открывает «Трофеи»
    await page.evaluate(() => { const g = window.__witch.game; g.addTrophy('trophy_thorn'); g._emit('t'); });
    await moveTo(page, 990, 5060);
    await page.waitForFunction(() => window.__witch.game.data.hub.revealed.trophies === true, null, { timeout: T });
    await page.waitForFunction(`${hubObj('hub_trophies')}.shownTrophies === 1`, null, { timeout: T });
    await page.waitForFunction(() => /трофей/i.test(window.__game.scene.getScene('UIScene').goalBanner?.bannerText || ''), null, { timeout: T });
    await dropBanner(page);
    await shot(`next-hub-shelf-${tag}`);
    await page.evaluate(`${hubObj('hub_trophies')}.interact()`);
    await page.locator('.nx-bag[data-bag-tab="trophies"]').waitFor({ timeout: T });
    assert.match(await page.locator('.nx-shelf-line').innerText(), /Полочка над печью/);
    await page.evaluate(() => window.__nextUi.closeModal());
    await page.waitForFunction(() => window.__witch.modalOpen === false, null, { timeout: T });
    console.log(`  ✓ [${tag}] Первый трофей: полка оттаяла, касание открывает «Трофеи»`);

    // вдали от дома кот зовёт: «Дома оттаяла кровать»
    await moveTo(page, 900, 4450);   // поляна над Хижиной: далеко от кровати, врагов рядом нет
    await page.waitForTimeout(500);
    await page.evaluate(() => { const g = window.__witch.game; g.data.story.flags.session_end_line = true; g._emit('t'); });   // этап 8: сны — с конца первой сессии
    await page.waitForFunction(() => window.__witch.game.data.hub.told?.bed === true, null, { timeout: T });
    assert.match(await banner(page), /кровать/i);
    assert.equal(await page.evaluate(() => window.__witch.game.data.hub.revealed.bed), undefined, 'без героини иней не тает');
    console.log(`  ✓ [${tag}] Вдали от дома кот зовёт: «Дома оттаяла кровать»`);
  }, { viewport, shotDir: process.env.NEXT_SHOT_DIR || null });
}

console.log('=== Новая версия, этап 6: Дом-хаб (браузер) ===');
await run({ width: 390, height: 844 }, '390');
await run({ width: 360, height: 640 }, '360');
console.log('\n✓ Этап 6: Дом-хаб в браузере');
