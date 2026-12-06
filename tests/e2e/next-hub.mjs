#!/usr/bin/env node
/**
 * tests/e2e/next-hub.mjs — новая версия, этап 6: Дом-хаб.
 * В Хижине: печь с котом Варфоломеем (касание — одна строка кота), стол с картой (открывает карту), Книга на пюпитре
 * (после первого чтения открывает Книгу). Под инеем — колодец, полка трофеев и кровать: их не коснуться. После первой
 * победы колодец во дворе тает на глазах, кот говорит строку. У колодца проступает Селена, камера поднимает колодец
 * над окном призыва: первый отклик — новый друг (свой показ, потом снова колодец), раз в день даром, сапфиры — со
 * второго касания. Первый трофей — полка оттаивает, касание открывает «Трофеи» Сумки. Вдали от дома кот зовёт домой.
 * Проверяется на 390×844 и 360×640.
 *   npm run build && node tests/e2e/next-hub.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser } from './next-harness.mjs';

const T = 45000;   // часы игры в безголовом браузере идут медленнее — ждём по условию, а не по времени

async function fits(page, sel) {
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
    await page.evaluate(() => {
      window.__witch.state.markEvent('prologue_seen');
      window.__witch.settings.set('hints', false);
      window.__witch.tutorial.hide();
      const u = window.__game.scene.getScene('UIScene'); if (u.dlg) u.closeDialogue(true);
    });
    await moveTo(page, 960, 5150);
    await page.waitForTimeout(800);

    // Хижина: что нужно — доступно; колодец, полка и кровать — под инеем, их не коснуться
    const st = await page.evaluate(() => {
      const s = window.__game.scene.getScene('ExplorationScene');
      const o = (id) => s.objects.find((x) => x.id === id);
      return {
        avail: Object.fromEntries(['magic_book', 'house_cauldron', 'hub_stove', 'hub_map', 'house_trunk', 'hub_well', 'hub_trophies', 'hub_bed'].map((id) => [id, !!o(id)?.isAvailable()])),
        frozen: ['hub_well', 'hub_trophies', 'hub_bed'].map((id) => o(id).frozen()),
        well: o('hub_well').sprite.texture.key, bedTint: o('hub_bed').sprite.isTinted, cat: !!o('hub_stove').cat?.visible,
        book: [o('magic_book').sprite.texture.key, o('magic_book').label],
      };
    });
    assert.deepEqual(st.avail, { magic_book: true, house_cauldron: true, hub_stove: true, hub_map: true, house_trunk: true, hub_well: false, hub_trophies: false, hub_bed: false });
    assert.deepEqual(st.frozen, [true, true, true]);
    assert.equal(st.well, 'prop_moon_well_frost', 'колодец под инеем');
    assert.ok(st.bedTint, 'кровать под инеем');
    assert.ok(st.cat, 'кот на печи');
    assert.deepEqual(st.book, ['prop_book_lectern', 'Читать']);
    await moveTo(page, 735, 5150);   // рядом с кроватью
    await page.waitForTimeout(600);
    assert.notEqual(await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').interaction.focus?.id), 'hub_bed', 'кровать под инеем не в фокусе');
    await shot(`next-hub-house-${tag}`);
    console.log(`  ✓ [${tag}] Хижина: Книга на пюпитре, печь с котом, карта, котёл, сундук; колодец, полка и кровать — под инеем`);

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

    // Книга после первого чтения открывает Книгу
    await page.evaluate(`(() => { const b = ${hubObj('magic_book')}; b.persist({ state: 'read' }); b.warm(); })()`);
    assert.equal(await page.evaluate(`${hubObj('magic_book')}.label`), 'Книга');
    await page.evaluate(`${hubObj('magic_book')}.interact()`);
    await page.locator('.v2-book').waitFor({ timeout: T });
    await page.evaluate(() => window.__nextUi.closeModal());
    await page.waitForFunction(() => window.__witch.modalOpen === false, null, { timeout: T });
    console.log(`  ✓ [${tag}] Книга на пюпитре открывает Книгу`);

    // первая победа — колодец во дворе тает на глазах, кот говорит строку
    await page.evaluate(() => { const g = window.__witch.game; g.data.victories = 1; g._emit('test_victory'); });
    await moveTo(page, 1010, 4800);
    await page.waitForFunction(`${hubObj('hub_well')}.melting === true`, null, { timeout: T });
    await shot(`next-hub-melt-${tag}`);
    await page.waitForFunction(() => window.__witch.game.data.hub.revealed.well === true, null, { timeout: T });
    await page.waitForFunction(() => /колодец/i.test(window.__game.scene.getScene('UIScene').goalBanner?.bannerText || ''), null, { timeout: T });
    assert.equal(await page.evaluate(`${hubObj('hub_well')}.sprite.texture.key`), 'prop_moon_well');
    await dropBanner(page);
    console.log(`  ✓ [${tag}] Первая победа: иней сходит с колодца, кот: «Глянь-ка…»`);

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
    assert.match(await page.locator('[data-well-line]').innerText(), /новый друг/, 'Селена: первый отклик — новый друг');
    assert.match(await page.locator('[data-well-summon="1"]').innerText(), /1 песня/);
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

    await page.locator('[data-well-summon="1"]').click();
    await page.locator('.v2-summon-reveal').waitFor({ timeout: T });
    await shot(`next-hub-reveal-${tag}`);
    await page.locator('[data-act="reveal-take"]').click();
    await page.locator('.nx-well').waitFor({ timeout: T });
    assert.equal(await page.locator('.nx-well-drop.is-new').count(), 1, 'новый друг в отклике');
    assert.equal(await page.evaluate(() => window.__witch.modalOpen), true, 'после показа — снова колодец');
    assert.equal(await page.evaluate(() => window.__witch.game.data.wellSongs), 0);
    console.log(`  ✓ [${tag}] Первый отклик: новый друг, свой показ — и снова колодец`);

    // раз в день — даром
    assert.match(await page.locator('[data-well-summon="1"]').innerText(), /Даром/);
    await page.locator('[data-well-summon="1"]').click();
    if (await page.locator('[data-act="reveal-take"]').count()) await page.locator('[data-act="reveal-take"]').click();
    await page.locator('.nx-well-drop').first().waitFor({ timeout: T });
    assert.equal(await page.evaluate(() => window.__witch.game.data.altars.lunarPulls), 2);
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
    console.log(`  ✓ [${tag}] Раз в день даром; сапфиры — со второго касания; нечем — кнопка спит`);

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
    await page.evaluate(() => { const g = window.__witch.game; g.data.dreamsOpen = true; g._emit('t'); });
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
