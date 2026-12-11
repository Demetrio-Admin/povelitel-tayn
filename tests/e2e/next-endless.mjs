#!/usr/bin/env node
/**
 * tests/e2e/next-endless.mjs — новая версия, этап 10: рост без сюжета в браузере (дизайн, разделы 4.4, 6.1, 10.3).
 * Просьбы пройдены → Селена у колодца: в воде проступила Башня снов → отражение Башни, окно со строкой Селены, бой за
 * первый этаж и снова окно Башни → кот: глубина сна → Сердце опушки, вожак I, спуск на II → строка свободного плавания →
 * «Лучшая победа» 15: трещина Разлома на карте края и семечко Агафьи → колпаки на лугу, посадка, строка кота → журнал
 * «Рост и дела дня». На 360×640 окна Башни, глубины, Разломов и Оранжереи влезают в экран.
 * Время покоя режиссёра (2,5 с игрового времени) в медленном безголовом браузере пропускаем: daily.update(3).
 *   npm run build && node tests/e2e/next-endless.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

const T = 45000;
const UI = (page, fn, arg) => page.evaluate(fn, arg);
const dropBanner = (page) => UI(page, () => { const u = window.__game.scene.getScene('UIScene'); u.goalBanner?.destroy(); u.goalBanner = null; });

async function until(page, what, fn, arg) {
  try {
    await page.waitForFunction(fn, arg, { timeout: T });
  } catch {
    const st = await UI(page, () => ({ mode: window.__witch.mode, modal: window.__witch.modalOpen, ladder: window.__witch.game.ladder,
      ui: window.__nextUi.modal?.name, banner: window.__game.scene.getScene('UIScene').goalBanner?.bannerText })).catch(() => ({}));
    throw new Error(`не дождались: ${what}\n${JSON.stringify(st)}`);
  }
}

/** Режиссёр говорит, когда игрок свободен 2,5 с: пропускаем ожидание и читаем строку (кот — баннер, житель — окно). */
async function nextLine(page) {
  await dropBanner(page);
  await UI(page, () => window.__game.scene.getScene('ExplorationScene').daily.update(3));
  await page.waitForTimeout(250);
  return UI(page, () => {
    const u = window.__game.scene.getScene('UIScene');
    if (u.modal?.opts?.title) { const r = { who: u.modal.opts.title, text: u.modal.opts.text || '' }; u.closeModal(u.modal.buttons[0]); return r; }
    return { who: 'cat', text: u.goalBanner?.bannerText || '' };
  });
}
async function lineMatching(page, re, tries = 8) {
  const heard = [];
  for (let i = 0; i < tries; i++) {
    const l = await nextLine(page);
    if (l.text) heard.push(l.text);
    if (re.test(l.text)) return l;
    await page.waitForTimeout(300);
  }
  const dbg = await UI(page, () => { const g = window.__witch.game; const s = window.__game.scene.getScene('ExplorationScene'); return { complete: g.ladderComplete, seen: g.data.story?.seenLines, fresh: g.ladderFresh?.id, mode: window.__witch.mode, modal: window.__witch.modalOpen, tr: s.inTransition, dlg: window.__witch.dialogue?.active, story: !!document.querySelector('.v2-story-open'), banner: !!window.__game.scene.getScene('UIScene').goalBanner }; });
  throw new Error(`строка ${re} не прозвучала; были: ${JSON.stringify(heard)}\n${JSON.stringify(dbg)}`);
}

async function go(page, x, y) {
  await UI(page, ([x, y]) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    s.player.stop(); s.player.setPosition(x, y); s.cameras.main.centerOn(x, y - s.followOffsetY);
  }, [x, y]);
  await page.waitForTimeout(450);
}
async function touch(page, id) {
  await until(page, `${id} доступен`, (id) => !!window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === id)?.isAvailable(), id);
  return UI(page, (id) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    const o = s.objects.find((x) => x.id === id);
    s.interaction.setFocus(o);
    const label = s.interaction.focusInfo()?.label;
    s.interaction.act(null);
    return label;
  }, id);
}
const visible = (page, id) => UI(page, (id) => {
  const o = window.__game.scene.getScene('ExplorationScene').objects.find((x) => x.id === id);
  return !!o && !o.removed && o.sprite.visible && o.isAvailable();
}, id);
async function fits(page, sel) {
  return UI(page, (s) => {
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
  await UI(page, () => {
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
const closeUi = (page) => UI(page, () => window.__nextUi.closeModal());

/** Поляна 1 пробуждена, дела 1–3 закрыты, дело №4 открыто, ступени кроме Башни и Глубины пройдены; отряд крепкий (бои — не предмет проверки). */
async function afterRequests(page) {
  await UI(page, () => {
    const g = window.__witch.game;
    g.data.worldState.masteredGlades.push('glade_1');
    (g.data.worldState.awakenedGlades ||= []).push('glade_1');
    g.data.casesCompleted.push('case_hearth_ember', 'case_invisible_thief', 'case_lying_miller_hand');
    g.data.story.flags.case_2_opened = true;
    g.data.story.flags.case_3_opened = true;
    g.data.story.flags.case_4_opened = true;
    g.data.heroLevel = 14;
    g.data.units.fam_badger.level = 14;
    g.data.coins = 5000;
    for (const id of ['powers', 'hunt', 'garden', 'frol', 'requests']) { g.ladder.seen[id] = true; g.ladder.first[id] = true; }
    g._emit('case_completed', { caseId: 'case_hearth_ember' });
  });
}

async function fullPath(page, shot) {
  await skipPrologue(page, 'village');
  await page.waitForTimeout(800);
  await afterRequests(page);
  await go(page, 1150, 4700);

  // 6. Башня снов: Селена у колодца, отражение Башни, первый этаж
  const selena = await lineMatching(page, /Башня снов/);
  assert.equal(selena.who, 'Селена', 'рядом с колодцем Селена говорит сама');
  assert.ok(await visible(page, 'well_tower'), 'отражение Башни проступило у колодца');
  await page.waitForTimeout(1200);
  await shot('next-endless-tower-mirage');
  assert.equal(await touch(page, 'well_tower'), 'Башня снов');
  await page.locator('#v2-ui [data-tower-selena]').waitFor({ timeout: T });
  await shot('next-endless-tower-window');
  await page.locator('#v2-ui [data-tower-floor="1"]').click();
  await finishFight(page);
  await page.locator('#v2-ui [data-tower-selena]').waitFor({ timeout: T });
  assert.equal(await UI(page, () => window.__witch.game.data.maxTowerFloor), 1);
  assert.equal(await UI(page, () => window.__witch.game.ladderDone('tower')), true);
  await closeUi(page);
  console.log('  ✓ Ступень 6: Селена у колодца, отражение Башни, первый этаж — и снова окно Башни');

  // 7. Глубина сна: кот, Сердце опушки, вожак I, спуск на II
  await lineMatching(page, /Глубже — злее и богаче/);
  const heart = await UI(page, () => { const o = window.__game.scene.getScene('ExplorationScene').objects.find((x) => x.id === 'g1b_heart'); return [o.x, o.baseY]; });
  await go(page, heart[0], heart[1] + 150);
  assert.equal(await touch(page, 'g1b_heart'), 'Глубина сна');
  await page.locator('#v2-ui [data-leader-card]').waitFor({ timeout: T });
  await shot('next-endless-depth');
  await page.locator('#v2-ui [data-leader-card] [data-leader="glade_1"]').click();
  await finishFight(page);
  await page.locator('#v2-ui [data-leader-card]').waitFor({ timeout: T });
  assert.equal(await UI(page, () => window.__witch.game.depthState('glade_1').unlocked), 2, 'вожак I открыл глубину II');
  await page.locator('#v2-ui [data-depth="glade_1:2"]').click();
  await page.waitForTimeout(250);
  assert.equal(await UI(page, () => window.__witch.game.ladderComplete), true);
  await shot('next-endless-depth-2');
  await closeUi(page);
  await lineMatching(page, /Всё, что Ясна оставила/);
  console.log('  ✓ Ступень 7: кот про глубину, Сердце опушки, вожак I, глубина II — и строка свободного плавания');

  // «Лучшая победа» 15 (вожак глубины II): Разломы и семечко Агафьи
  await UI(page, () => window.__witch.game.recordVictory(15, 'вожак: Светлячковая опушка, глубина II', 'guardian_thornmother'));
  await go(page, 900, 4560);
  await lineMatching(page, /Иней на карте края треснул/);
  const agafya = await lineMatching(page, /семечко/);
  assert.ok(await UI(page, () => window.__witch.game.seedQty('stone_moss')) === 1, 'семечко Агафьи');
  void agafya;
  await page.waitForTimeout(900);
  assert.ok(await visible(page, 'yard_greenhouse'), 'колпаки на лугу за двором');
  await go(page, 870, 4500);
  await page.waitForTimeout(800);
  await shot('next-endless-greenhouse-yard');
  await touch(page, 'yard_greenhouse');
  await page.locator('#v2-ui [data-gh-plant="0:stone_moss"]').waitFor({ timeout: T });
  await page.locator('#v2-ui [data-gh-plant="0:stone_moss"]').click();
  await page.waitForTimeout(250);
  assert.equal(await UI(page, () => window.__witch.game.greenhouseSlots()[0].plant), 'stone_moss');
  assert.ok(await UI(page, () => !!window.__witch.game.squadSpec.familiars.find((f) => f.id === 'fam_badger')?.bonus), 'Барсук сильнее от мха');
  await shot('next-endless-greenhouse');
  await closeUi(page);
  await lineMatching(page, /Мох в стекле/);
  console.log('  ✓ «Лучшая победа» 15: кот про трещину Разлома, семечко Агафьи, мох в колпаке — Барсук сильнее');

  // Разлом на карте края
  await UI(page, () => window.__game.scene.getScene('UIScene').openMap({ region: true }));
  await page.waitForTimeout(500);
  await UI(page, () => { const u = window.__game.scene.getScene('UIScene'); u.regionSel = 'rift'; u.openRegion({ region: true }); });
  await page.waitForTimeout(500);
  await shot('next-endless-region-rift');
  const opened = await UI(page, () => {
    const u = window.__game.scene.getScene('UIScene');
    const b = u.modal?.buttons?.find((x) => x.label === 'В Разлом');
    if (!b) return false;
    u.closeModal(b);
    return true;
  });
  assert.ok(opened, 'у трещины на карте — кнопка «В Разлом»');
  await page.locator('#v2-ui [data-rift-row]').first().waitFor({ timeout: T });
  await closeUi(page);
  console.log('  ✓ Карта края: трещина Разлома, «В Разлом» открывает уровни');

  // Журнал: рост и дела дня
  await go(page, 1150, 4700);
  await UI(page, () => window.__nextUi.openBook('journal'));
  await page.locator('#v2-ui [data-grow-goals]').waitFor({ timeout: T });
  const goals = await page.locator('#v2-ui [data-grow-goal]').evaluateAll((els) => els.map((e) => e.dataset.growGoal));
  assert.deepEqual(goals, ['tower', 'depth_glade_1', 'rift', 'greenhouse', 'tasks']);
  await UI(page, () => document.querySelector('#v2-ui [data-grow-goals]')?.scrollIntoView({ block: 'start' }));
  await shot('next-endless-journal');
  await page.locator('#v2-ui [data-grow-goal="greenhouse"] [data-goal-path]').click();
  await until(page, 'путь к Оранжерее', () => !window.__nextUi.modal && window.__game.scene.getScene('ExplorationScene').pathTarget('grow:yard_greenhouse') === 'yard_greenhouse', null);
  console.log('  ✓ Журнал: «Рост и дела дня» — Башня, глубина, Разломы, Оранжерея, дела дня; «Путь» ведёт к колпакам');
}

/** 360×640: окна роста влезают в экран, кнопки боя видны. */
async function smallScreen(page, shot) {
  await skipPrologue(page, 'village');
  await page.waitForTimeout(800);
  await afterRequests(page);
  await UI(page, () => {
    const g = window.__witch.game;
    g.ladder.seen.tower = true; g.claimTowerFloor(1);
    g.ladder.seen.depth = true; g.resolveLeader({ gladeId: 'glade_1', depth: 1 }); g.setDepth('glade_1', 2);
    g.recordVictory(15, 'проверка', null);
    g.act('ladder_seen', { id: 'rift' }); g.act('ladder_seen', { id: 'greenhouse' });
    g.act('greenhouse_plant', { slot: 0, plant: 'stone_moss' });
  });
  for (const [name, opts, sel] of [['tower', {}, '[data-tower-floor="2"]'], ['depth', { gladeId: 'glade_1' }, '[data-leader-card] [data-leader]'],
    ['rift', {}, '[data-rift-level]'], ['greenhouse', {}, '[data-gh-up]']]) {
    await UI(page, ([n, o]) => window.__nextUi.openModal(n, o), [name, opts]);
    await page.locator(`#v2-ui ${sel}`).first().waitFor({ timeout: T });
    const f = await fits(page, '#v2-ui .v2-modal');
    assert.ok(f.ok, `окно ${name} влезает: ${f.why}`);
    await UI(page, (q) => document.querySelector(q)?.scrollIntoView({ block: 'center' }), `#v2-ui ${sel}`);
    await page.waitForTimeout(150);
    const b = await fits(page, `#v2-ui ${sel}`);
    assert.ok(b.ok, `кнопка в окне ${name} видна: ${b.why}`);
    await shot(`next-endless-360-${name}`);
    await closeUi(page);
  }
  console.log('  ✓ 360×640: окна Башни, глубины, Разломов и Оранжереи влезают, кнопки видны');
}

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await fullPath(page, shot);
});
await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await smallScreen(page, shot);
}, { viewport: { width: 360, height: 640 } });
console.log('\n✓ Этап 10: рост без сюжета в браузере');
