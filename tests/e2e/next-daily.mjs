#!/usr/bin/env node
/**
 * tests/e2e/next-daily.mjs — новая версия, этап 9: каждый день и лестница открытий в браузере (дизайн, раздел 10.3).
 * Дело пекаря закрыто → кот: «Силы» (Книга открывается на «Силах», Огонь 2) → Горан у тропы: первая охота даром,
 * бой Охоты из окна и назад во двор на то же место → огород на глазах, семя Спорика в грядку → кот передаёт весть Фрола,
 * у лавки первая покупка даром → доска просьб: Книга → «Задания», первая просьба → каравай на крыльце → утренний сон и
 * сонный тайник на поляне. На 390×844 — весь путь; на 360×640 — окна Охоты, огорода, Лавки и «Заданий» влезают в экран.
 *   npm run build && node tests/e2e/next-daily.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

const T = 45000;

const dropBanner = (page) => page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.goalBanner?.destroy(); u.goalBanner = null; });
const banner = (page) => page.evaluate(() => window.__game.scene.getScene('UIScene').goalBanner?.bannerText || '');
const ladder = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__witch.game.ladder)));
/** Сюжет идёт дальше (дела здесь не предмет проверки): открыть дело `open`, закрыть дело `close`, отметить Башню пройденной. */
const story = (page, step) => page.evaluate(({ open, close, tower }) => {
  const g = window.__witch.game;
  if (close) { g.data.casesCompleted.push(close); g._emit('case_completed', { caseId: close }); }
  if (tower) { g.ladder.seen.tower = true; g.ladder.first.tower = true; }
  if (open) g.setStoryFlag(`case_${open}_opened`);
}, step);

async function until(page, what, fn, arg) {
  try {
    await page.waitForFunction(fn, arg, { timeout: T });
  } catch {
    const st = await page.evaluate(() => ({ mode: window.__witch.mode, modal: window.__witch.modalOpen, ladder: window.__witch.game.ladder,
      banner: window.__game.scene.getScene('UIScene').goalBanner?.bannerText, uiModal: window.__game.scene.getScene('UIScene').modal?.titleText, dbg: (() => { const s = window.__game.scene.getScene('ExplorationScene'), cam = s?.cameras?.main; return {
        scenes: window.__game.scene.getScenes(true).map((x) => x.scene.key), inTransition: !!s?.inTransition,
        fade: cam ? { running: !!cam.fadeEffect?.isRunning, complete: !!cam.fadeEffect?.isComplete, alpha: cam.fadeEffect?.alpha } : null,
        dialogue: !!window.__witch.dialogue?.active, storyOpen: !!document.querySelector('.v2-story-open'), dom: !!document.querySelector('#v2-ui .v2-modal'),
        uiMode: window.__game.scene.getScene('UIScene').mode, bannerVisible: window.__game.scene.getScene('UIScene').goalBanner?.visible, bannerTimer: (()=>{const t=window.__game.scene.getScene('UIScene').goalBanner?.timer;return t && {paused:t.paused,elapsed:t.elapsed,delay:t.delay};})(), domModal:window.__nextUi.modal?.name, fresh: window.__witch.game.ladderFresh?.id || null, powersOpen: window.__witch.game.ladderOpen?.('powers'), onb: window.__witch.game.data.onboardingStep }; })() })).catch(() => ({}));
    throw new Error(`не дождались: ${what}\n${JSON.stringify(st)}`);
  }
}
const free = (page) => until(page, 'мир свободен', () => window.__witch.mode === 'exploration' && !window.__witch.modalOpen && !document.querySelector('.v2-story-open'), null);

async function go(page, x, y) {
  await page.evaluate(([x, y]) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    s.player.stop(); s.player.setPosition(x, y); s.cameras.main.centerOn(x, y - s.followOffsetY);
  }, [x, y]);
  await page.waitForTimeout(450);
}

async function touch(page, id) {
  await until(page, `${id} доступен`, (id) => !!window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === id)?.isAvailable(), id);
  return page.evaluate((id) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    const o = s.objects.find((x) => x.id === id);
    s.interaction.setFocus(o);
    const label = s.interaction.focusInfo()?.label;
    s.interaction.act(null);
    return label;
  }, id);
}

const visible = (page, id) => page.evaluate((id) => {
  const o = window.__game.scene.getScene('ExplorationScene').objects.find((x) => x.id === id);
  return !!o && !o.removed && o.sprite.visible && o.isAvailable();
}, id);

async function fits(page, sel) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { ok: false, why: 'нет элемента' };
    const r = el.getBoundingClientRect();
    return { ok: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, why: `${Math.round(r.left)}..${Math.round(r.right)} × ${Math.round(r.top)}..${Math.round(r.bottom)} в ${innerWidth}×${innerHeight}` };
  }, sel);
}

async function finishFight(page) {
  await page.locator('#v2-ui >> text=В бой!').waitFor({ timeout: T });
  await page.locator('#v2-ui >> text=В бой!').click();
  await page.waitForFunction(() => { const cs = window.__game.scene.getScene('CombatScene'); return cs?.engine && !cs.paused; }, null, { timeout: T });
  await page.evaluate(() => {
    const cs = window.__game.scene.getScene('CombatScene');
    for (let n = 0; !cs.engine.finished && n < 20000; n++) {
      const c = cs.engine.pendingCard;
      if (c) { cs.engine.chooseCard((c.options.find((o) => o.risk === 'safe') || c.options[0]).id); cs.cardShown = false; }
      cs.engine.step();
    }
  });
  await page.locator('#v2-ui >> text=Победа!').waitFor({ timeout: T });
  await page.locator('#v2-ui button', { hasText: 'Продолжить' }).first().click();
  await until(page, 'снова мир', () => window.__game.scene.isActive('ExplorationScene') && window.__game.scene.isActive('UIScene'), null);
}

/** Поляна 1 пройдена: страж пал, Сердце бьётся, уголёк в печи — дело пекаря закрыто. */
async function closeGlade1(page) {
  await page.evaluate(() => {
    const g = window.__witch.game;
    g.data.worldState.masteredGlades.push('glade_1');
    (g.data.worldState.awakenedGlades ||= []).push('glade_1');
    // Регрессия старого сохранения после калитки: там Огонь ещё I,
    // поэтому сохраняем подсказку и проверку прежней ступени. Новую
    // первую прокачку до деревни проверяет next-prologue.mjs.
    g.data.powers.fire = 1;
    g._syncPowerSpells();
    g.data.heroLevel = 6;
    g.data.coins = 400;
    g.addItem('rune_dust', 6);
    g.data.casesCompleted.push('case_hearth_ember');
    g._emit('case_completed', { caseId: 'case_hearth_ember' });
  });
}

/** Окно жителя (Горан): ждём, читаем текст, закрываем первой кнопкой. */
async function closeDialog(page, title) {
  await until(page, `окно «${title}»`, (t) => (window.__game.scene.getScene('UIScene').modal?.opts?.title || '') === t, title);
  const text = await page.evaluate(() => window.__game.scene.getScene('UIScene').modal.opts.text || '');
  await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.closeModal(u.modal.buttons[0]); });
  return text;
}

// Для событий, которые запускаются через 2,5 с игрового времени: программно ускоряем
// только спокойное ожидание режиссёра в headless WebGL. Никаких флагов/наград напрямую.
async function advanceDaily(page, condition, arg = null) {
  for (let tries = 0; tries < 12; tries++) {
    if (await page.evaluate(condition, arg)) return;
    await dropBanner(page);  // игрок может закрыть предыдущую плашку
    await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').daily.update(9));
    await page.waitForTimeout(300);
  }
  assert.ok(await page.evaluate(condition, arg), 'режиссёр объявил событие');
}

async function fullPath(page, shot) {
  await skipPrologue(page, 'village');
  await page.waitForTimeout(800);
  await go(page, 900, 4700);
  await dropBanner(page);
  assert.deepEqual(await page.evaluate(() => ['yard_hunt', 'yard_garden', 'yard_board', 'porch_karavai', 'dream_cache'].map((id) => {
    const o = window.__game.scene.getScene('ExplorationScene').objects.find((x) => x.id === id);
    return !!o && o.sprite.visible;
  })), [false, false, false, false, false], 'до дела пекаря мест каждого дня не видно');
  console.log('  ✓ До дела пекаря во дворе нет ни тропы Охоты, ни огорода, ни доски, ни каравая');

  // 1. «Силы»: кот говорит про пыль Терновницы, Книга открывается на «Силах»
  await closeGlade1(page);
  await advanceDaily(page, id => !!window.__witch.game.ladder.seen[id], 'powers');
  await page.waitForTimeout(300);
  assert.match(await banner(page), /рунная пыль|Силы/);
  await dropBanner(page);
  await go(page, 900, 5100);
  await touch(page, 'magic_book');
  await page.waitForSelector('#v2-ui [data-power-up="fire"]', { timeout: T });
  await shot('next-daily-powers');
  await page.locator('#v2-ui [data-power-up="fire"]').click();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__witch.game.powerLevel('fire')), 2);
  await page.evaluate(() => window.__nextUi.closeModal());
  console.log('  ✓ Ступень 1: кот про пыль Терновницы, Книга открылась на «Силах», Огонь 2');

  // 2. Охота: Горан у тропы, первая — даром; бой из окна и назад на то же место
  await go(page, 1300, 4680);
  await dropBanner(page);
  await advanceDaily(page, id => !!window.__witch.game.ladder.seen[id], 'hunt');
  const goranText = await closeDialog(page, 'Горан');
  assert.match(goranText, /Первая охота|Кошмары вернулись/);
  await free(page);
  assert.ok(await visible(page, 'yard_hunt'), 'тропа Охоты появилась');
  assert.ok(await visible(page, 'porch_karavai'), 'и каравай на крыльце (после первой ступени)');
  await page.waitForTimeout(1500);
  await shot('next-daily-hunt-trail');
  await go(page, 1460, 4660);
  await dropBanner(page);
  const huntLabel = await touch(page, 'yard_hunt');
  assert.equal(huntLabel, 'Охота даром');
  await page.waitForSelector('#v2-ui [data-hunt-goran]', { timeout: T });
  const huntText = await page.locator('#v2-ui .v2-hunt').innerText();
  assert.match(huntText, /Горан: «Первая охота — за мой счёт/);
  assert.match(huntText, /Бой даром/);
  await shot('next-daily-hunt-window');
  const energy0 = await page.evaluate(() => window.__witch.game.data.moonEnergy);
  const at = await page.evaluate(() => { const p = window.__game.scene.getScene('ExplorationScene').player; return [Math.round(p.x), Math.round(p.y)]; });
  await page.locator('#v2-ui [data-hunt="glade_1:herbs"]').click();
  await until(page, 'бой Охоты', () => window.__game.scene.isActive('CombatScene'), null);
  await finishFight(page);
  const after = await page.evaluate(() => { const p = window.__game.scene.getScene('ExplorationScene').player; return { at: [Math.round(p.x), Math.round(p.y)], energy: window.__witch.game.data.moonEnergy, first: !!window.__witch.game.ladder.first.hunt }; });
  assert.deepEqual(after.at, at, 'после Охоты — на том же месте во дворе');
  assert.equal(after.energy, energy0, 'первая охота — даром');
  assert.ok(after.first);
  const goranAfter = await closeDialog(page, 'Горан');
  assert.match(goranAfter, /лунной энергии/);
  console.log('  ✓ Ступень 2: Горан у тропы, первая охота даром, бой из окна, после боя — на том же месте и слово про энергию');

  // 3. Огород: кот про первое семечко, грядки на глазах, семя в грядку (ступень ждёт, пока открыто дело №2)
  await free(page);
  assert.equal(await page.evaluate(() => !!window.__witch.game.ladder.seen.garden), false, 'огород не раньше дела №2');
  await story(page, { open: 2 });
  await advanceDaily(page, id => !!window.__witch.game.ladder.seen[id], 'garden');
  await page.waitForTimeout(300);
  assert.match(await banner(page), /грядки.*семечко/);
  assert.ok(await page.evaluate(() => window.__witch.game.garden.seeds.includes('lunar_herb')), 'первое семечко выдано');
  await dropBanner(page);
  await go(page, 330, 4700);
  await touch(page, 'yard_garden');
  await page.waitForSelector('#v2-ui .v2-garden [data-plant]', { timeout: T });
  await shot('next-daily-garden-window');
  await page.locator('#v2-ui .v2-garden [data-plant]').first().click();
  await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => window.__witch.game.ladder.first.garden));
  await page.evaluate(() => window.__nextUi.closeModal());
  await page.waitForTimeout(600);
  assert.ok(await page.evaluate(() => window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === 'yard_garden').sprouts.length >= 1), 'росток на грядке');
  await shot('next-daily-garden');
  console.log('  ✓ Ступень 3: огород появился, первое семя в грядке, росток виден');

  // 4. Лавка Фрола: далеко — кот передаёт весть; у лавки первая покупка даром
  // (между ними — дело №2 и Башня снов, их проверяют next-finale.mjs и next-endless.mjs; Лавка ждёт дела №3)
  await free(page);
  await story(page, { close: 'case_invisible_thief', tower: true, open: 3 });
  await advanceDaily(page, id => !!window.__witch.game.ladder.seen[id], 'frol');
  await page.waitForTimeout(300);
  assert.match(await banner(page), /Фрол/);
  await dropBanner(page);
  await until(page, 'Фрол в деревне', () => !!window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === 'ch1_frol'), null);
  await go(page, 3120, 4720);
  const frolLabel = await touch(page, 'ch1_frol');
  assert.equal(frolLabel, 'Лавка · даром');
  await page.waitForSelector('#v2-ui .v2-frol [data-frol-buy]', { timeout: T });
  assert.match(await page.locator('#v2-ui .v2-frol').innerText(), /Первое — даром/);
  await shot('next-daily-frol-window');
  const coins0 = await page.evaluate(() => window.__witch.game.data.coins);
  await page.locator('#v2-ui .v2-frol [data-frol-buy]').first().click();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__witch.game.data.coins), coins0, 'даром');
  await page.evaluate(() => window.__nextUi.closeModal());
  console.log('  ✓ Ступень 4: кот передаёт весть Фрола, у лавки первая покупка даром');

  // 5. Просьбы: доска во дворе → Книга «Задания», первая просьба по силам
  await go(page, 1560, 4520);
  await free(page);
  await story(page, { close: 'case_lying_miller_hand' });
  await advanceDaily(page, id => !!window.__witch.game.ladder.seen[id], 'requests');
  await dropBanner(page);
  assert.ok(await visible(page, 'yard_board'));
  await page.evaluate(() => window.__witch.game.addItem('lunar_herb', 3));
  await touch(page, 'yard_board');
  await page.waitForSelector('#v2-ui [data-fulfill="starter_tikhon_pie"]', { timeout: T });
  await shot('next-daily-tasks');
  await page.locator('#v2-ui [data-fulfill="starter_tikhon_pie"]').click();
  await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => window.__witch.game.ladderDone('requests')));
  await page.evaluate(() => window.__nextUi.closeModal());
  console.log('  ✓ Ступень 5: доска просьб открыла «Задания», первая просьба выполнена');
  // последняя ступень, Глубина сна, ждёт дела №4 (её проверяет next-endless.mjs)
  assert.equal(await page.evaluate(() => window.__witch.game.ladderOpen('depth')), false, 'Глубина — не раньше дела №4');

  // Каравай на крыльце: взять раз в день
  await go(page, 820, 4900);
  await free(page);
  const coinsK = await page.evaluate(() => window.__witch.game.data.coins);
  await touch(page, 'porch_karavai');
  await page.waitForTimeout(900);
  const k = await page.evaluate(() => ({ coins: window.__witch.game.data.coins, ready: window.__witch.game.karavaiReady }));
  assert.ok(k.coins > coinsK && !k.ready, 'каравай взят');
  assert.equal(await visible(page, 'porch_karavai'), false);
  console.log('  ✓ Каравай Тихона на крыльце: взят, до завтра его нет');

  // Утренний сон → тайник дня на поляне из сна
  await page.evaluate(() => { const g = window.__witch.game; g.act('story_flag', { flag: 'session_end_line' }); g.act('watch_dream'); });
  await until(page, 'тайник на месте', () => window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === 'dream_cache')?.sprite.visible, null);
  const cache = await page.evaluate(() => { const o = window.__game.scene.getScene('ExplorationScene').objects.find((x) => x.id === 'dream_cache'); return { x: o.x, y: o.y, zone: window.__witch.game.dreamCache.zoneId }; });
  assert.ok(cache.y < 4030, 'тайник — на поляне, не во дворе');
  await free(page);
  await advanceDaily(page, () => /сундучок/.test(window.__game.scene.getScene('UIScene').goalBanner?.bannerText || ''));
  await dropBanner(page);
  await go(page, cache.x, cache.y + 60);
  await shot('next-daily-dream-cache');
  await touch(page, 'dream_cache');
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => window.__witch.game.dreamCache), null);
  console.log(`  ✓ Сонный тайник дня — на участке ${cache.zone}, кот подсказал, тайник открыт`);
  assert.deepEqual(Object.keys((await ladder(page)).first).sort(), ['frol', 'garden', 'hunt', 'requests', 'tower']);
}

/** 360×640: окна каждого дня влезают в экран. */
async function smallScreen(page, shot) {
  await skipPrologue(page, 'village');
  await page.evaluate(() => { const g = window.__witch.game; g.act('ladder_legacy'); g.garden.seeds.push('lunar_herb'); });
  for (const [name, sel] of [['hunt', '.v2-hunt'], ['garden', '.v2-garden'], ['frol', '.v2-frol']]) {
    await page.evaluate((n) => window.__nextUi.openModal(n), name);
    await page.waitForSelector(`#v2-ui ${sel}`, { timeout: T });
    const f = await fits(page, `#v2-ui ${sel}`);
    assert.ok(f.ok, `${name}: ${f.why}`);
    await shot(`next-daily-${name}-360`);
    await page.evaluate(() => window.__nextUi.closeModal());
  }
  await page.evaluate(() => window.__nextUi.openBook('tasks'));
  await page.waitForSelector('#v2-ui [data-fulfill]', { timeout: T });
  await shot('next-daily-tasks-360');
  await page.evaluate(() => window.__nextUi.closeModal());
  console.log('  ✓ 360×640: окна Охоты, огорода, Лавки и «Задания» влезают в экран');
}

console.log('=== Новая версия, этап 9: каждый день (браузер) ===');
await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await fullPath(page, (n) => shot(`${n}-390`));
});
await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await smallScreen(page, shot);
}, { viewport: { width: 360, height: 640 } });
console.log('\n✓ Этап 9 в браузере');
