#!/usr/bin/env node
/**
 * tests/e2e/next-prologue.mjs — новая версия, этап 8: пролог и Поляна 1 в браузере (дизайн, разделы 5 и 10.1–10.2).
 * Сессия 1: ночь и голос Ясны → кот будит → Огонь жжёт терн, Барсук в отряде → засада Куста-воришки и учебный бой →
 * кнопка Взгляда зовёт, печать на пороге → колодец оттаял, один зверь из трёх → Книга оттаяла, рецепт картинками →
 * две лунные травы → варка по шагам (разжечь, травы, помешать, разлить) → Тихон в калитке, появляется «Карта» →
 * печь Тихона: иней — первая улика → корни → кокон Ежа (Отвар тепла), печать на камне → «Ложись…» → сон Ясны и утро.
 * Сессия 2: следы в чаще → Терновница → ритуал у Сердца → виновник в Книге («Дела») → уголёк в печь, дело закрыто,
 * Тень Ткача. Полный путь — на 390×844; на 360×640 — ночь, крыльцо, бой, окна колодца и рецепта.
 *   npm run build && node tests/e2e/next-prologue.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser } from './next-harness.mjs';

const T = 45000;   // часы игры в безголовом браузере идут медленнее — ждём по условию

const step = (page) => page.evaluate(() => window.__witch.game.storyStep?.id || null);
const quest = (page) => page.evaluate(() => window.__witch.quests.currentStep().id);
const banner = (page) => page.evaluate(() => window.__game.scene.getScene('UIScene').goalBanner?.bannerText || '');
const dropBanner = (page) => page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.goalBanner?.destroy(); u.goalBanner = null; });
const free = (page) => until(page, 'мир свободен', () => window.__witch.mode === 'exploration' && !window.__witch.modalOpen && !document.querySelector('.v2-story-open'), null);
const obj = (id) => `window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === '${id}')`;

/** Ждёт условие; не дождались — в ошибке видно, чего ждали и что было в игре. */
async function until(page, what, fn, arg) {
  try {
    await page.waitForFunction(fn, arg, { timeout: T });
  } catch {
    const st = await page.evaluate(() => ({ step: window.__witch.game.storyStep?.id, mode: window.__witch.mode, modal: window.__witch.modalOpen,
      banner: window.__game.scene.getScene('UIScene').goalBanner?.bannerText, flags: Object.keys(window.__witch.game.data.story.flags), dbg: (() => { const s = window.__game.scene.getScene('ExplorationScene'), cam = s?.cameras?.main; return {
        scenes: window.__game.scene.getScenes(true).map((x) => x.scene.key), inTransition: !!s?.inTransition,
        fade: cam ? { running: !!cam.fadeEffect?.isRunning, complete: !!cam.fadeEffect?.isComplete, alpha: cam.fadeEffect?.alpha } : null,
        dialogue: !!window.__witch.dialogue?.active, storyOpen: !!document.querySelector('.v2-story-open'), dom: !!document.querySelector('#v2-ui .v2-modal'),
        fresh: window.__witch.game.ladderFresh?.id || null, powersOpen: window.__witch.game.ladderOpen?.('powers'), onb: window.__witch.game.data.onboardingStep }; })() })).catch(() => ({}));
    throw new Error(`не дождались: ${what}\n${JSON.stringify(st)}`);
  }
}

async function go(page, x, y) {
  await page.evaluate(([x, y]) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    s.player.stop(); s.player.setPosition(x, y); s.cameras.main.centerOn(x, y - s.followOffsetY);
  }, [x, y]);
  await page.waitForTimeout(450);
}

/** Касание предмета как у игрока: он в фокусе (ближайший доступный), кнопка действия. */
async function touch(page, id, ability = null) {
  await page.waitForFunction((id) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    return !!s.objects.find((o) => o.id === id)?.isAvailable();
  }, id, { timeout: T });
  return page.evaluate(([id, ab]) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    const o = s.objects.find((x) => x.id === id);
    s.interaction.setFocus(o);
    const label = s.interaction.focusInfo()?.label;
    s.interaction.act(ab);
    return label;
  }, [id, ability]);
}

// При телепортации между точками тест не тратит время ходьбы, поэтому ждём откат Взгляда.
async function sight(page) {
  await page.waitForFunction(() => { const s = window.__game.scene.getScene('ExplorationScene'); return s.time.now >= (s.sightReadyAt || 0) && s.canAct(); }, null, { timeout: 90000 });
  await page.evaluate(() => window.__game.scene.getScene('UIScene').pressSight());
}

async function fits(page, sel) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { ok: false, why: 'нет элемента' };
    const r = el.getBoundingClientRect();
    return { ok: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, why: `${Math.round(r.left)}..${Math.round(r.right)} × ${Math.round(r.top)}..${Math.round(r.bottom)} в ${innerWidth}×${innerHeight}` };
  }, sel);
}

/** Бой отряда доигрывается движком (карты паузы — надёжный вариант), затем «Продолжить», как у игрока. */
async function finishFight(page) {
  await page.waitForFunction(() => { const cs = window.__game.scene.getScene('CombatScene'); return cs?.engine && !cs.paused; }, null, { timeout: T });
  await page.evaluate(() => {
    const cs = window.__game.scene.getScene('CombatScene');
    for (let n = 0; !cs.engine.finished && n < 20000; n++) {
      const c = cs.engine.pendingCard;
      if (c) { cs.engine.chooseCard((c.options.find((o) => o.risk === 'safe') || c.options[0]).id); cs.cardShown = false; }
      if (cs.engine.charms >= 10) cs.engine.queueAction({ type: 'charms' });
      else if (cs.engine.playerSparks) cs.engine.queueAction({ type: 'spell', id: 'spell_fire' });
      cs.engine.step();
    }
  });
  await page.locator('#v2-ui >> text=Победа!').waitFor({ timeout: T });
  await page.locator('#v2-ui button', { hasText: 'Продолжить' }).first().click();
  await until(page, '() => window.__game.scene.isActive(\'ExplorationScene\') && window.__game.scene.isActive(\'UI', () => window.__game.scene.isActive('ExplorationScene') && window.__game.scene.isActive('UIScene'), null);
}

/** Ночь → кот будит → Барсук → засада и учебный бой. */
async function porch(page, shot, tag) {
  await page.waitForSelector('.v2-story-open.is-night', { timeout: T });
  await page.waitForTimeout(1600);
  const night = await page.evaluate(() => ({ text: document.querySelector('.v2-story-open').innerText, mode: window.__witch.mode, squad: window.__witch.game.data.squadSlots.length }));
  assert.match(night.text, /Пока мотылёк на пороге, Ткач тебя не найдёт/);
  assert.match(night.text, /голос ясны/i);
  assert.equal(night.mode, 'cutscene', 'мир стоит, пока идёт ночь');
  assert.equal(night.squad, 0, 'Барсука ещё нет');
  await shot(`next-prologue-night-${tag}`);
  if (await page.locator('.v2-story-open:not(.is-out)').count()) {
    try { await page.locator('.v2-story-open:not(.is-out)').click({ force: true, timeout: 3000 }); }
    catch (e) { if (await page.locator('.v2-story-open:not(.is-out)').count()) throw e; }
  }   // касание пропускает; в медленном браузере вступление может завершиться само
  await free(page);
  await until(page, '() => /Ясны нет/.test(window.__game.scene.getScene(\'UIScene\').goalBanner?.bannerText || \'\'', () => /Ясны нет/.test(window.__game.scene.getScene('UIScene').goalBanner?.bannerText || ''), null);
  assert.equal(await step(page), 'p3_badger');
  assert.equal(await page.evaluate(() => document.querySelector('[data-hud="map"], .nx-side-map')?.offsetParent ?? null), null);
  assert.equal(await page.evaluate(() => window.__game.scene.getScene('UIScene').mapShown || false), false, 'карты ещё нет');
  await shot(`next-prologue-wake-${tag}`);
  await dropBanner(page);
  console.log(`  ✓ [${tag}] Ночь: голос Ясны, касание — и кот будит: «Ясны нет…»`);

  // Проверяем тот же контракт, которым пользуются кнопки HUD и Журнала.
  const goal = await page.evaluate(() => window.__nextUi.worldCtx.objective());
  assert.equal(goal.id, 'porch_badger');
  assert.equal(goal.action, 'Путь');
  assert.ok(await page.evaluate(() => window.__nextUi.worldCtx.followObjective('Путь').ok));
  await until(page, 'видимый маршрут к терновнику', () => window.__game.scene.getScene('ExplorationScene').trailMemo?.id === 'porch_badger', null);
  await go(page, 772, 4740);
  const label = await touch(page, 'porch_badger');
  assert.equal(label, 'Огонь');
  await page.waitForTimeout(1200);
  assert.equal(await step(page), 'p3_badger', 'касание не применяет Огонь');
  if (tag === '390') {
    assert.equal(await page.evaluate(() => window.__nextUi.worldCtx.objective()?.action), 'Огонь');
    assert.ok(await page.evaluate(() => window.__nextUi.worldCtx.followObjective('Огонь').ok));
  } else await touch(page, 'porch_badger', 'fire');
  await until(page, '() => window.__witch.game.data.onboardingStep >= 1', () => window.__witch.game.data.onboardingStep >= 1, null);
  assert.deepEqual(await page.evaluate(() => window.__witch.game.data.squadSlots), ['fam_badger']);
  await page.waitForTimeout(900);
  await shot(`next-prologue-badger-${tag}`);
  console.log(`  ✓ [${tag}] Огонь сжёг терн — Моховой Барсук в отряде`);

  // засада: Куст-воришка выскакивает, учебный бой начинается сам
  await until(page, '() => window.__game.scene.isActive(\'CombatScene\')', () => window.__game.scene.isActive('CombatScene'), null);
  assert.equal(await page.evaluate(() => window.__game.scene.getScene('CombatScene').meta.mode), 'tutorial');
  await page.waitForTimeout(800);
  await shot(`next-prologue-fight-${tag}`);
  const fire = page.locator('[data-spell="spell_fire"].coach');
  await fire.waitFor({ timeout: T });
  const fightTime = () => page.evaluate(() => window.__game.scene.getScene('CombatScene').engine.time);
  const mark = await fightTime();
  await page.waitForTimeout(1100);
  assert.equal(await fightTime(), mark, 'метка ждёт заклинания');
  await fire.click();
  await page.locator('#v2-ui >> text=Победа!').waitFor({ timeout: T });
  assert.match(await page.locator('#v2-ui').innerText(), /Моховой Барсук теперь с тобой/);
  assert.match(await page.locator('#v2-ui').innerText(), /До следующего уровня: \d+ опыта/);
  assert.doesNotMatch(await page.locator('#v2-ui').innerText(), /×0/);
  await page.locator('#v2-ui button', { hasText: 'Продолжить' }).first().click();
  await free(page);
  assert.equal(await page.evaluate(() => window.__witch.game.data.onboardingStep), 2);
  assert.equal(await step(page), 'p5_seal');
  await until(page, '() => window.__game.scene.getScene(\'UIScene\').sightBtn.glow.scale > 1.3', () => window.__game.scene.getScene('UIScene').sightBtn.glow.scale > 1.3, null);
  console.log(`  ✓ [${tag}] Засада и учебный бой: «Победа!», куст рассыпался, кнопка Взгляда зовёт`);
}

async function session1(page, shot, tag) {
  // печать на пороге: видна только Взглядом
  await go(page, 900, 4790);
  assert.equal(await page.evaluate(`${obj('porch_seal')}.isAvailable()`), false, 'печать под пеленой — без Взгляда не коснуться');
  assert.equal(await page.evaluate(() => window.__nextUi.worldCtx.objective()?.action), 'Взгляд');
  assert.ok(await page.evaluate(() => window.__nextUi.worldCtx.followObjective('Взгляд').ok));
  await until(page, '${obj(\'porch_seal\')}.seen === true', `${obj('porch_seal')}.seen === true`, null);
  await page.waitForTimeout(500);
  await shot(`next-prologue-seal-${tag}`);
  await touch(page, 'porch_seal');
  await until(page, '() => window.__witch.game.data.onboardingStep >= 3', () => window.__witch.game.data.onboardingStep >= 3, null);
  await until(page, '() => /Печать изнутри/.test(window.__game.scene.getScene(\'UIScene\').goalBanner?.bannerText', () => /Печать изнутри/.test(window.__game.scene.getScene('UIScene').goalBanner?.bannerText || ''), null);
  assert.equal(await step(page), 'p7_well');
  await dropBanner(page);
  console.log(`  ✓ [${tag}] Взгляд проявил печать на пороге — улика, след мотылька к колодцу`);

  // колодец оттаял на глазах; три огонька — один зверь
  await go(page, 1150, 4920);
  await until(page, '() => window.__witch.game.data.hub.revealed.well === true', () => window.__witch.game.data.hub.revealed.well === true, null);
  await until(page, '${obj(\'hub_well\')}.melting !== true', `${obj('hub_well')}.melting !== true`, null);
  assert.equal(await page.evaluate(`${obj('magic_book')}.frostShown`), true, 'Книга пока под инеем');
  await touch(page, 'hub_well');
  await page.locator('.v2-well-choice').waitFor({ timeout: T });
  assert.equal(await page.locator('[data-well-pick]').count(), 3);
  let fit = await fits(page, '.v2-well-in');
  assert.ok(fit.ok, `выбор у колодца в экране: ${fit.why}`);
  await shot(`next-prologue-well-${tag}`);
  await page.locator('[data-well-pick]').nth(2).click();
  assert.equal(await step(page), 'p7_well', 'просмотр не делает выбор');
  await page.locator('[data-well-pick]').first().click();
  assert.equal(await page.locator('[data-well-pick][aria-pressed=true]').count(), 1);
  await page.locator('[data-well-confirm]').click();
  await page.locator('[data-act="reveal-take"]').click({ timeout: T });
  await free(page);
  assert.equal(await page.evaluate(() => window.__witch.game.data.squadSlots.length), 2, 'зверь из колодца — в отряде');
  await until(page, '() => /Ещё один рот/.test(window.__game.scene.getScene(\'UIScene\').goalBanner?.bannerText |', () => /Ещё один рот/.test(window.__game.scene.getScene('UIScene').goalBanner?.bannerText || ''), null);
  await dropBanner(page);
  console.log(`  ✓ [${tag}] Лунный колодец: один зверь из трёх — в отряде`);

  // Книга оттаивает сама, рецепт — картинками
  await go(page, 900, 5110);
  await until(page, '${obj(\'magic_book\')}.frostShown === false && !${obj(\'magic_book\')}.thawing', `${obj('magic_book')}.frostShown === false && !${obj('magic_book')}.thawing`, null);
  assert.equal(await step(page), 'p8_book');
  assert.equal(await touch(page, 'magic_book'), 'Читать');
  await page.locator('.v2-recipe').waitFor({ timeout: T });
  fit = await fits(page, '.v2-recipe-page');
  assert.ok(fit.ok, `рецепт в экране: ${fit.why}`);
  await shot(`next-prologue-recipe-${tag}`);
  await page.locator('.v2-recipe').click();
  await free(page);
  assert.equal(await step(page), 'p8_brew');
  assert.equal(await quest(page), 'p8_brew');
  assert.equal(await page.evaluate(() => window.__witch.game.itemQty('lunar_herb')), 3);
  assert.equal(await page.evaluate(`${obj('brew_herb_1')}.isAvailable()`), false);
  await go(page, 990, 5205);
  assert.equal(await touch(page, 'house_cauldron'), 'Сварить отвар');
  await until(page, 'отвар готов', () => window.__witch.game.storyFlag('brew_done'), null);
  assert.equal(await page.evaluate(() => window.__witch.game.itemQty('lunar_herb')), 1);
  assert.ok(await page.evaluate(() => window.__witch.game.itemQty('det_warmth') > 0), 'Отвар тепла в сумке');
  await shot(`next-prologue-brew-${tag}`);
  await until(page, '() => /В калитку стучат/.test(window.__game.scene.getScene(\'UIScene\').goalBanner?.bannerTe', () => /В калитку стучат/.test(window.__game.scene.getScene('UIScene').goalBanner?.bannerText || ''), null);
  await dropBanner(page);
  console.log(`  ✓ [${tag}] Отвар тепла из добычи у крыльца; в калитку стучат`);

  // Тихон: «Третью ночь гаснет печь» — деревня и карта края открыты
  await go(page, 1680, 4660);
  await touch(page, 'yard_tikhon');
  await until(page, '() => !!window.__game.scene.getScene(\'UIScene\').modal', () => !!window.__game.scene.getScene('UIScene').modal, null);
  await shot(`next-prologue-tikhon-${tag}`);
  await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(u.modal.buttons[0]); });
  await until(page, '() => window.__witch.game.storyFlag(\'tikhon_knocked\')', () => window.__witch.game.storyFlag('tikhon_knocked'), null);
  await until(page, '() => window.__game.scene.getScene(\'UIScene\').mapShown === true', () => window.__game.scene.getScene('UIScene').mapShown === true, null);
  assert.equal(await step(page), 'v1_village');
  assert.equal(await page.evaluate(`${obj('npc_goran')}?.requirementsMet()`), true, 'жители двора вышли');
  console.log(`  ✓ [${tag}] Тихон в калитке — деревня, жители и «Карта» открыты`);

  // печь Тихона: иней в горячей печи — первая улика
  await go(page, 2236, 4650);
  await until(page, '() => window.__witch.game.storyFlag(\'village_visited\')', () => window.__witch.game.storyFlag('village_visited'), null);
  assert.equal(await touch(page, 'village_oven'), 'Заглянуть');
  await until(page, '() => window.__witch.game.data.story.clues.includes(\'clue_frost_in_oven\')', () => window.__witch.game.data.story.clues.includes('clue_frost_in_oven'), null);
  await page.waitForTimeout(700);
  await shot(`next-prologue-oven-${tag}`);
  assert.equal(await quest(page), 'roots');
  console.log(`  ✓ [${tag}] Печь Тихона: иней — улика 1 из 3; цель: корни`);

  // корни — опушка: кокон Ежа (Отвар тепла), печать на камне Взглядом
  await go(page, 400, 4300);
  await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').combatBlockedUntil = 1e12);
  await touch(page, 'corrupted_roots', 'fire');
  await until(page, '() => window.__witch.state.hasEvent(\'fire_gate_open\')', () => window.__witch.state.hasEvent('fire_gate_open'), null);
  await free(page);
  assert.equal(await step(page), 'g1_cocoon');
  await go(page, 677, 3400);
  await touch(page, 'g1a_cocoon');
  await until(page, 'окно кокона', () => !!window.__game.scene.getScene('UIScene').modal?.buttons, null);
  await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(u.modal.buttons[0]); });   // «Отвар тепла»
  await until(page, '() => window.__witch.game.data.units.fam_hedgehog?.unlocked', () => window.__witch.game.data.units.fam_hedgehog?.unlocked, null);
  await free(page);
  await go(page, 868, 3580);
  await sight(page);
  await touch(page, 'seal_glade_1');
  await until(page, '() => window.__witch.game.data.story.clues.includes(\'clue_seal_stone\')', () => window.__witch.game.data.story.clues.includes('clue_seal_stone'), null);
  await free(page);
  assert.equal(await step(page), 'g1_tracks');
  console.log(`  ✓ [${tag}] Опушка: Отвар тепла открыл кокон — Ёж в отряде; печать на камне — улика 2 из 3`);

  // участок б, потом домой — кот зовёт спать, кровать оттаивает, сон Ясны и утро
  await go(page, 620, 2200);
  await until(page, '() => window.__witch.game.data.story.seenLines?.g1b_visit', () => window.__witch.game.data.story.seenLines?.g1b_visit, null);
  await go(page, 900, 5150);
  await until(page, '() => window.__witch.game.storyFlag(\'session_end_line\')', () => window.__witch.game.storyFlag('session_end_line'), null);
  await until(page, '() => /приснится/.test(window.__game.scene.getScene(\'UIScene\').goalBanner?.bannerText || \'', () => /приснится/.test(window.__game.scene.getScene('UIScene').goalBanner?.bannerText || ''), null);
  await dropBanner(page);
  await go(page, 735, 5180);
  await until(page, '() => window.__witch.game.data.hub.revealed.bed === true', () => window.__witch.game.data.hub.revealed.bed === true, null);
  await until(page, '${obj(\'hub_bed\')}.melting !== true', `${obj('hub_bed')}.melting !== true`, null);
  await dropBanner(page);
  await touch(page, 'hub_bed');
  await page.waitForSelector('.v2-story-open.is-dream', { timeout: T });
  await page.waitForTimeout(1800);
  await shot(`next-prologue-dream-${tag}`);
  await page.locator('.v2-story-open').click();
  await free(page);
  await until(page, '() => /звала Ясну/.test(window.__game.scene.getScene(\'UIScene\').goalBanner?.bannerText || ', () => /звала Ясну/.test(window.__game.scene.getScene('UIScene').goalBanner?.bannerText || ''), null);
  assert.equal(await page.evaluate(() => window.__witch.game.dreamDue), false, 'сон досмотрен');
  await shot(`next-prologue-morning-${tag}`);
  await dropBanner(page);
  console.log(`  ✓ [${tag}] «Ложись…» — кровать оттаяла, сон Ясны, утро: «Ты во сне звала Ясну»`);
}

async function session2(page, shot, tag) {
  await go(page, 633, 430);
  await sight(page);
  await touch(page, 'clue_thorns_soot');
  await until(page, '() => window.__witch.game.data.story.clues.includes(\'clue_thorns_soot\')', () => window.__witch.game.data.story.clues.includes('clue_thorns_soot'), null);
  await free(page);
  assert.equal(await step(page), 'g1_guard');

  await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); const g = s.enemies.find((e) => e.id === 'guard_1'); s.player.setPosition(g.x, g.y + 200); s.combatBlockedUntil = 0; s.startCombat(g); });
  await until(page, '() => window.__game.scene.isActive(\'CombatScene\')', () => window.__game.scene.isActive('CombatScene'), null);
  await page.locator('#v2-ui >> text=В бой!').waitFor({ timeout: T });
  if (await page.locator('#v2-ui button', { hasText: 'Быстрая победа' }).count()) {
    await page.locator('#v2-ui button', { hasText: 'Быстрая победа' }).click();
    await page.locator('#v2-ui button', { hasText: 'Продолжить' }).first().click({ timeout: T });
    await until(page, '() => window.__game.scene.isActive(\'ExplorationScene\') && window.__game.scene.isActive(\'UI', () => window.__game.scene.isActive('ExplorationScene') && window.__game.scene.isActive('UIScene'), null);
  } else {
    await page.locator('#v2-ui >> text=В бой!').click();
    await finishFight(page);
  }
  await free(page);
  assert.ok(await page.evaluate(() => window.__witch.game.itemQty('baker_ember') > 0), 'уголёк пекаря');
  assert.equal(await step(page), 'g1_ritual');
  console.log(`  ✓ [${tag}] Следы в чаще — улика 3 из 3; Матушка-Терновница повержена, уголёк у героини`);

  await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); s.combatBlockedUntil = 1e12; const h = s.objects.find((o) => o.id === 'g1b_heart'); s.player.setPosition(h.x + 60, h.baseY + 160); s.cameras.main.centerOn(h.x, h.baseY - 200); h.interact(); });
  await until(page, 'ручной ритуал у Старого дуба', () => window.__game.scene.getScene('UIScene').modal?.buttons?.some(b => b.label === 'Прикрыть искру ладонями'), null);
  await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(u.modal.buttons.find(b => b.label === 'Прикрыть искру ладонями')); });
  await until(page, '() => window.__witch.game.storyFlag(\'ritual_done\')', () => window.__witch.game.storyFlag('ritual_done'), null);
  await page.waitForTimeout(3500);
  await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); if (u.modal) u.closeModal(null); });
  await free(page);
  assert.equal(await step(page), 'g1_verdict');

  // виновник — в Книге, закладка «Дела»
  assert.equal(await page.evaluate(() => window.__nextUi.worldCtx.objective()?.action), 'Дела');
  assert.ok(await page.evaluate(() => window.__nextUi.worldCtx.followObjective('Дела').ok));
  await page.locator('.v2-suspect').first().waitFor({ timeout: T });
  await shot(`next-prologue-case-${tag}`);
  await page.locator('[data-suspect$=":mitya"]').click();
  assert.equal(await page.evaluate(() => window.__witch.game.storyFlag('verdict_done')), false, 'неверный ответ — думай ещё');
  await page.locator('[data-suspect$=":shadow"]').click();
  await until(page, '() => window.__witch.game.storyFlag(\'verdict_done\')', () => window.__witch.game.storyFlag('verdict_done'), null);
  await page.evaluate(() => window.__nextUi.closeModal());
  await free(page);
  assert.equal(await step(page), 'g1_oven');

  await go(page, 2236, 4650);
  assert.equal(await touch(page, 'village_oven'), 'Вернуть уголёк');
  await until(page, '() => window.__witch.game.data.casesCompleted.includes(\'case_hearth_ember\')', () => window.__witch.game.data.casesCompleted.includes('case_hearth_ember'), null);
  await until(page, '() => /Тихон/.test(window.__game.scene.getScene(\'UIScene\').modal?.opts?.title || \'\')', () => /Тихон/.test(window.__game.scene.getScene('UIScene').modal?.opts?.title || ''), null);
  await page.waitForTimeout(500);
  await shot(`next-prologue-oven-lit-${tag}`);
  await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(u.modal.buttons[0]); });
  await until(page, '() => /Ткач/.test(window.__game.scene.getScene(\'UIScene\').modal?.opts?.title || \'\')', () => /Ткач/.test(window.__game.scene.getScene('UIScene').modal?.opts?.title || ''), null);
  await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(u.modal.buttons[0]); });
  await free(page);
  assert.equal(await page.evaluate(`${obj('village_oven')}.label`), 'Печь');
  assert.equal(await quest(page), 'g2_open', 'сюжет идёт дальше сразу, «Силы» — в стороне, в журнале');
  console.log(`  ✓ [${tag}] Ритуал у Сердца, виновник в «Делах», уголёк в печь — дело №1 закрыто, Тень Ткача, дальше — дело №2`);
}

console.log('=== Новая версия, этап 8: пролог и Поляна 1 (браузер) ===');
await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await porch(page, shot, '390');
  await session1(page, shot, '390');
  await session2(page, shot, '390');
}, { viewport: { width: 390, height: 844 }, shotDir: process.env.NEXT_SHOT_DIR || null });

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await porch(page, shot, '360');
  // окна колодца и рецепта на маленьком экране
  await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').prologue.skipPorch());
  await go(page, 1150, 4920);
  await until(page, '() => window.__witch.game.data.hub.revealed.well === true', () => window.__witch.game.data.hub.revealed.well === true, null);
  await until(page, '${obj(\'hub_well\')}.melting !== true', `${obj('hub_well')}.melting !== true`, null);
  await touch(page, 'hub_well');
  await page.locator('.v2-well-choice').waitFor({ timeout: T });
  let fit = await fits(page, '.v2-well-in');
  assert.ok(fit.ok, `выбор у колодца в экране: ${fit.why}`);
  await shot('next-prologue-well-360');
  await page.locator('[data-well-pick]').nth(1).click();
  await page.locator('[data-well-confirm]').click();
  await page.locator('[data-act="reveal-take"]').click({ timeout: T });
  await free(page);
  await page.evaluate(`${obj('magic_book')}.thaw()`);
  await go(page, 900, 5110);
  await until(page, '${obj(\'magic_book\')}.frostShown === false && !${obj(\'magic_book\')}.thawing', `${obj('magic_book')}.frostShown === false && !${obj('magic_book')}.thawing`, null);
  await touch(page, 'magic_book');
  await page.locator('.v2-recipe').waitFor({ timeout: T });
  fit = await fits(page, '.v2-recipe-page');
  assert.ok(fit.ok, `рецепт в экране: ${fit.why}`);
  await shot('next-prologue-recipe-360');
  console.log('  ✓ [360] окна колодца и рецепта в экране');
}, { viewport: { width: 360, height: 640 }, shotDir: process.env.NEXT_SHOT_DIR || null });

console.log('\n✓ Этап 8: пролог и Поляна 1 в браузере');
