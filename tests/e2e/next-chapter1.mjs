#!/usr/bin/env node
/**
 * tests/e2e/next-chapter1.mjs — новая версия, этап 7: карта главы 1 «Иней».
 * Заречье грузится без «дыр» (дальний пакет деревни и полян 2–4 приходит в фоне); Огонь сжигает корни за двором;
 * на участке опушки — подпись поляны, визит и сбор травы; страж повержен — шаг ведёт к Сердцу; ритуал будит поляну:
 * иней сходит, фонарь горит, стена инея на тропе к Грибной тропе тает и пускает дальше. Карта края: «Край пробуждён:
 * 1 из 4», поляны серебром и золотом, перенос на открытую поляну. Проверяется на 390×844 и 360×640.
 *   npm run build && node tests/e2e/next-chapter1.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

const T = 45000;
const S = "window.__game.scene.getScene('ExplorationScene')";
const step = (page) => page.evaluate(() => window.__witch.quests.currentStep().id);
const settle = (page) => page.waitForFunction(() => window.__witch.mode === 'exploration' && !window.__witch.modalOpen, null, { timeout: T });
const moveTo = (page, x, y) => page.evaluate(([x, y]) => {
  const s = window.__game.scene.getScene('ExplorationScene');
  s.player.stop(); s.player.setPosition(x, y); s.cameras.main.centerOn(x, y - s.followOffsetY);
}, [x, y]);

async function boot(page, open) {
  await open('?reset&skipmenu');
  await skipPrologue(page);   // этап 8: пролог проверяет next-prologue.mjs
  await page.evaluate(() => {
    const w = window.__witch;
    w.state.markEvent('prologue_seen');
    w.state.markEvent('unlock_telekinesis_1');
    w.state.markEvent('first_world_interaction');
    w.settings.set('hints', false);
    w.tutorial.hide();
    const u = window.__game.scene.getScene('UIScene'); if (u.dlg) u.closeDialogue(true);
    window.__game.scene.getScene('ExplorationScene').combatBlockedUntil = 1e12;   // кошмары не нападают, пока ходим по краю
  });
  // дальний пакет (деревня, поляны 2–4) пришёл: предметы, кошмары и дома на месте, «дыр» нет
  await page.waitForFunction(() => { const s = window.__game.scene.getScene('ExplorationScene'); return !s.lazyObjects.length && !s.lazyEnemies.length && !s.lazyProps.length; }, null, { timeout: T });
  const st = await page.evaluate(() => {
    const s = window.__game.scene.getScene('ExplorationScene');
    return { loc: s.loc.name, missing: s.children.list.filter((o) => o.texture?.key === '__MISSING').length, objs: s.objects.length, enemies: s.enemies.length };
  });
  assert.equal(st.loc, 'Заречье');
  assert.equal(st.missing, 0, 'нет картинок-заглушек «__MISSING»');
  assert.ok(st.objs > 240 && st.enemies > 55, `предметы и кошмары края: ${st.objs} / ${st.enemies}`);
}

async function full(viewport, tag) {
  await withNextBrowser(async ({ page, open, shot }) => {
    await boot(page, open);
    console.log(`  ✓ [${tag}] Заречье: деревня и поляны догрузились в фоне, заглушек нет`);
    // этап 8: после калитки — печь Тихона в деревне (первая улика), потом корни
    assert.equal(await step(page), 'v1_village');
    await moveTo(page, 2236, 4660);
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === 'village_oven').interact());
    await page.waitForFunction(() => window.__witch.game.data.story.clues.includes('clue_frost_in_oven'), null, { timeout: T });
    await settle(page);
    assert.equal(await step(page), 'roots');
    console.log(`  ✓ [${tag}] Печь Тихона: иней в горячей печи — первая улика, цель: корни`);

    // Корни за двором: Огонь
    await moveTo(page, 400, 4300);
    await page.waitForTimeout(400);
    await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); const o = s.objects.find((x) => x.id === 'corrupted_roots'); s.interaction.setFocus(o); s.interaction.act('fire'); });
    await page.waitForFunction(() => window.__witch.state.hasEvent('fire_gate_open'), null, { timeout: T });
    await settle(page);
    assert.equal(await step(page), 'g1_seal');
    console.log(`  ✓ [${tag}] Огонь сжёг корни — цель: печать у ручья; ёж ждёт на боковой тропе`);

    // Участок опушки: подпись поляны, визит, сбор травы
    await moveTo(page, 625, 3880);
    await page.waitForFunction(() => window.__game.scene.getScene('ExplorationScene').zone?.id === 'glade_1_a', null, { timeout: T });
    const banner = await page.evaluate(() => window.__game.scene.getScene('UIScene').zoneBanner?.list?.map((t) => t.text).join(' / ') || '');
    assert.match(banner, /Светлячковая опушка/);
    assert.ok(await page.evaluate(() => window.__witch.game.zoneState('glade_1_a').visits >= 1), 'визит на участок засчитан');
    await shot(`next-ch1-glade1-${tag}`);
    const herb = await page.evaluate(async () => {
      const s = window.__game.scene.getScene('ExplorationScene'), g = window.__witch.game;
      const n = s.objects.find((o) => o.cfg.kind === 'zone_node' && o.zoneId === 'glade_1_a' && (!o.def.live || o.def.live === 'frost') && o.isAvailable());
      const before = g.itemQty(n.def.herb);
      s.player.setPosition(n.x, n.baseY + 40);
      n.interact(); await new Promise((r) => setTimeout(r, 900));
      if (g.itemQty(n.def.herb) === before && n.isAvailable()) { n.interact(); await new Promise((r) => setTimeout(r, 900)); }   // спящая трава сначала оттаивает
      return { herb: n.def.herb, got: g.itemQty(n.def.herb) - before };
    });
    assert.ok(herb.got > 0, `трава собрана: ${herb.herb} +${herb.got}`);
    console.log(`  ✓ [${tag}] участок «Ручей у опушки»: подпись поляны, визит, трава в сумке`);

    // Страж опушки: бой отряда (итог — как после «Победа!»), шаг ведёт к Сердцу
    await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); const g = s.enemies.find((e) => e.id === 'guard_1'); const gs = window.__witch.game; gs.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' }); /* prepared fixture for map and ritual, not a balance playthrough */ gs.addHeroXp(300); gs.data.powers.fire = 3; gs.data.units.fam_badger.level = 2; gs.data.units.fam_badger.cauldronSlots[0] = true; s.player.setPosition(g.x, g.y + 200); s.combatBlockedUntil = 0; s.startCombat(g); });
    await page.waitForFunction(() => window.__game.scene.isActive('CombatScene'), null, { timeout: T });
    await page.locator('#v2-ui >> text=В бой!').waitFor({ timeout: T });
    assert.match(await page.locator('#v2-ui').innerText(), /Сборы: Матушка-Терновница|Терновница/);
    // Страж требует живого боя. Проверяем, что нет мгновенной кнопки; ускоряем только течение симуляции.
    assert.equal(await page.locator('[data-act=prep-quick]').count(), 0);
    await page.locator('[data-act=prep-go]').click();
    await page.waitForFunction(() => { const cs = window.__game.scene.getScene('CombatScene'); return cs?.engine && !cs.paused; }, null, { timeout: T });
    await page.evaluate(() => {
      const cs = window.__game.scene.getScene('CombatScene'), e = cs.engine;
      for (let n = 0; !e.finished && n < 1200; n++) {
        if (e.pendingCard) { const c = e.pendingCard, id = c.kind === 'low' ? 'shield_all' : c.kind === 'wave' ? 'focus_back' : 'interrupt'; e.chooseCard((c.options.find(o => o.id === id && !o.disabled) || c.options.find(o => o.risk === 'safe') || c.options[0]).id); cs.cardShown = false; }
        if (e.openBud && e.playerSparks) e.queueAction({ type: 'spell', id: 'spell_fire_bud', targetIdx: e.openBud.slotIdx });
        else if (n % 5 === 0 && e.charms >= 10) e.queueAction({ type: 'charms' });
        else if (n % 5 === 0 && e.playerSparks) { const foes=e.enemies.filter(u=>u.alive), target=foes.find(u=>e._findReaction('spell_fire',u))||foes.find(u=>u.id==='enemy_dream_moth')||foes[0]; if(target && (e._findReaction('spell_fire',target)||e.playerSparks>=2))e.queueAction({ type: 'spell', id: 'spell_fire', targetIdx: target.slotIdx }); }
        e.step();
      }
    });
    await page.locator('#v2-ui >> text=Победа!').waitFor({ timeout: T });
    await page.locator('#v2-ui button', { hasText: 'Продолжить' }).first().click({ timeout: T });
    await page.waitForFunction(() => window.__game.scene.isActive('ExplorationScene') && window.__game.scene.isActive('UIScene'), null, { timeout: T });
    await settle(page);
    const g1 = await page.evaluate(() => ({
      mastered: window.__witch.game.data.worldState.masteredGlades.includes('glade_1'),
      gone: window.__game.scene.getScene('ExplorationScene').enemies.find((e) => e.id === 'guard_1').defeated,
    }));
    assert.deepEqual(g1, { mastered: true, gone: true });
    assert.ok(await page.evaluate(() => window.__witch.game.itemQty('baker_ember') > 0), 'уголёк пекаря — у героини');
    assert.deepEqual(await page.evaluate(() => window.__witch.game.data.squadSlots), ['fam_badger', 'fam_hedgehog'], 'спасённый ёж вступает только после победы');
    console.log(`  ✓ [${tag}] Терновница повержена, уголёк пекаря в сумке`);

    // Ритуал у Старого дуба: поляна просыпается, фонарь горит, иней сходит, стена инея к Грибной тропе тает
    await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); s.combatBlockedUntil = 1e12; const h = s.objects.find((o) => o.id === 'g1b_heart'); s.player.setPosition(h.x + 60, h.baseY + 160); s.cameras.main.centerOn(h.x, h.baseY - 200); h.interact(); });
    await page.waitForFunction(() => window.__game.scene.getScene('UIScene').modal?.buttons?.some(b => b.label === 'Прикрыть искру ладонями'), null, { timeout: T });
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(u.modal.buttons.find(b => b.label === 'Прикрыть искру ладонями')); });
    await page.waitForFunction(() => (window.__witch.game.data.worldState.awakenedGlades || []).includes('glade_1'), null, { timeout: T });
    await page.waitForTimeout(3500);
    await shot(`next-ch1-heart-${tag}`);
    const awake = await page.evaluate(() => {
      const s = window.__game.scene.getScene('ExplorationScene');
      const frost = [...s.propViews.values()].filter((v) => v.p.until === 'ch1_glade_1_awake');
      return { lantern: s.objects.find((o) => o.id === 'lantern_glade_1').lit(), frostShown: frost.filter((v) => v.img.visible).length, frost: frost.length,
        heart: s.objects.find((o) => o.id === 'g1b_heart').sprite.texture.key };
    });
    assert.equal(awake.lantern, true, 'фонарь опушки горит');
    assert.ok(awake.frost > 0 && awake.frostShown === 0, `иней опушки сошёл (${awake.frostShown} из ${awake.frost})`);
    assert.equal(awake.heart, 'prop_heart_oak_awake');
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); if (u.modal) u.closeModal(null); });
    // сюжет Поляны 1 (кокон, улики, дело пекаря) проверяет next-prologue.mjs — здесь он закрыт хранилищем
    await page.evaluate(() => {
      const g = window.__witch.game;
      g.unlockFamiliar('fam_hedgehog');
      for (const c of ['clue_seal_stone', 'clue_thorns_soot']) if (!g.data.story.clues.includes(c)) g.data.story.clues.push(c);
      g.data.story.flags.verdict_done = true;
      g.data.casesCompleted.push('case_hearth_ember');
      g.openLadderLegacy();   // лестницу открытий (этап 9) проверяет next-daily.mjs
      g._emit('story_flag');
    });
    await settle(page);
    assert.equal(await step(page), 'g2_open');   // этап 11: дело №2 у Агафьи
    await moveTo(page, 1800, 4420);
    await page.waitForFunction(() => window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === 'frost_glade_2').removed, null, { timeout: T });
    const path = await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); s.navCache = null; const r = s.planPath(1800, 3900); return !!r?.complete; });
    assert.ok(path, 'тропа на Грибную тропу открыта');
    console.log(`  ✓ [${tag}] Сердце опушки бьётся: фонарь, иней сошёл, стена инея растаяла — цель: страж Грибной тропы`);

    // Карта края: золото и серебро, «Край пробуждён: 1 из 4», перенос на открытую поляну
    await page.evaluate(() => window.__witch.bus.emit('ui:open-map', { region: true }));
    await page.waitForFunction(() => !!window.__game.scene.getScene('UIScene').modal, null, { timeout: T });
    const region = await page.evaluate(() => {
      const u = window.__game.scene.getScene('UIScene'), all = [];
      const walk = (list) => list.forEach((o) => { all.push(o); if (o.list) walk(o.list); });
      walk(u.children.list);
      return { cap: all.find((o) => o.name === 'region-awake')?.text || '', pins: all.map((o) => o.name).filter((n) => n?.startsWith('region-pin-')) };
    });
    assert.equal(region.cap, 'Край пробуждён: 1 из 4');
    assert.deepEqual(region.pins.sort(), ['region-pin-glade_1', 'region-pin-glade_2', 'region-pin-glade_3', 'region-pin-glade_4', 'region-pin-home', 'region-pin-village']);
    await shot(`next-ch1-region-${tag}`);
    await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(null); });
    await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').onDomTravel('glade_2'));
    await page.waitForFunction(() => window.__game.scene.getScene('ExplorationScene').zone?.id === 'glade_2_a', null, { timeout: T });
    const locked = await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').domTravelTarget('glade_3'));
    assert.match(locked.locked || '', /иней/i, 'на закрытую поляну не перенести');
    console.log(`  ✓ [${tag}] карта края: «Край пробуждён: 1 из 4», шесть мест, перенос на Грибную тропу; закрытая — объяснение`);
  }, { viewport });
}

async function small(viewport, tag) {
  await withNextBrowser(async ({ page, open, shot }) => {
    await boot(page, open);
    await moveTo(page, 2400, 4800);
    await page.waitForFunction(() => window.__game.scene.getScene('ExplorationScene').zone?.id === 'village', null, { timeout: T });
    await page.waitForTimeout(1200);
    await shot(`next-ch1-village-${tag}`);
    await page.evaluate(() => window.__witch.bus.emit('ui:open-map', { region: true }));
    await page.waitForFunction(() => !!window.__game.scene.getScene('UIScene').modal, null, { timeout: T });
    await page.waitForTimeout(500);
    await shot(`next-ch1-region-${tag}`);
    console.log(`  ✓ [${tag}] деревня и карта края на маленьком экране`);
  }, { viewport });
}

await full({ width: 390, height: 844 }, '390');
await small({ width: 360, height: 640 }, '360');
console.log('\n✓ Этап 7: край главы 1 проходится в браузере');
