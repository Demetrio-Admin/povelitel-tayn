#!/usr/bin/env node
/**
 * tests/e2e/next-finale.mjs — новая версия, этап 11: поляны 2–4 и финал главы 1 в браузере (дизайн, разделы 3, 5, 7).
 * Лестница пройдена → кот: «Агафья машет» → «!» над Агафьей, её беда и дело №2 → Медведь повержен (состояние) →
 * камень у гриба-великана поднимается Телекинезом, Сердце тропы открыто → плита на опушке: тайник → Поляны 3–4
 * (состояние) → письмо Ясны у колеса → Очищающий отвар в колодец деревни: дело №4 закрыто → бумажная птица у колодца,
 * свиток Мирры, событие мира chapter_1_complete и итог главы → журнал: «Ведьмин Град ждёт». На 360×640 окна финала
 * и разговор с жителем влезают в экран. Бои и Сердца проверяют тесты этапов 7–8; здесь — то, что добавил этап 11.
 *   npm run build && node tests/e2e/next-finale.mjs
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
    const st = await UI(page, () => ({ mode: window.__witch.mode, modal: window.__witch.modalOpen, step: window.__witch.game.storyStep?.id,
      ui: window.__nextUi.modal?.name, dlg: window.__game.scene.getScene('UIScene').modal?.opts?.title })).catch(() => ({}));
    throw new Error(`не дождались: ${what}\n${JSON.stringify(st)}`);
  }
}

/** Реплика ставится один раз. Не сносим её, если естественный update опередил
 * проверку. Закрываем только чужую плашку и читаем настоящую реплику в том же
 * кадре, в котором режиссёр получил свои 3 секунды спокойствия. */
async function lineMatching(page, re, tries = 8) {
  const heard = [];
  for (let i = 0; i < tries; i++) {
    const lines = await UI(page, (pattern) => {
      const ui = window.__game.scene.getScene('UIScene');
      const current = ui.goalBanner?.bannerText;
      if (current && new RegExp(pattern).test(current)) return [current];
      ui.goalBanner?.destroy();
      ui.goalBanner = null;
      window.__game.scene.getScene('ExplorationScene').glades.update(3);
      return [current, ui.goalBanner?.bannerText].filter(Boolean);
    }, re.source);
    heard.push(...lines);
    const line = lines.find(text => re.test(text));
    if (line) return line;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
  }
  throw new Error(`строка ${re} не прозвучала; были: ${JSON.stringify(heard)}`);
}

async function go(page, x, y) {
  await UI(page, ([x, y]) => {
    const s = window.__game.scene.getScene('ExplorationScene');
    s.player.stop(); s.player.setPosition(x, y); s.cameras.main.centerOn(x, y - s.followOffsetY);
  }, [x, y]);
  await page.waitForTimeout(450);
}
const objAt = (page, id) => UI(page, (id) => { const o = window.__game.scene.getScene('ExplorationScene').objects.find((x) => x.id === id); return o ? [o.x, o.baseY ?? o.y] : null; }, id);
async function goTo(page, id, dy = 130) {
  await until(page, `${id} в мире`, (id) => !!window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === id), id);
  const at = await objAt(page, id);
  assert.ok(at, `${id} есть в мире`);
  await go(page, at[0], at[1] + dy);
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
/** Окно разговора (UIScene): заголовок, текст, подписи кнопок. */
const dialog = (page) => UI(page, () => { const m = window.__game.scene.getScene('UIScene').modal; return m?.opts ? { title: m.opts.title, text: m.opts.text, buttons: m.buttons.map((b) => b.label) } : null; });
const press = (page, label) => UI(page, (label) => { const u = window.__game.scene.getScene('UIScene'); const b = u.modal?.buttons?.find((x) => x.label === label); if (b) u.closeModal(b); return !!b; }, label);
async function fits(page, sel) {
  return UI(page, (s) => {
    const el = document.querySelector(s);
    if (!el) return { ok: false, why: 'нет элемента' };
    const r = el.getBoundingClientRect();
    return { ok: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, why: `${Math.round(r.left)}..${Math.round(r.right)} × ${Math.round(r.top)}..${Math.round(r.bottom)} в ${innerWidth}×${innerHeight}` };
  }, sel);
}

/** Поляна 1 пробуждена, дело пекаря закрыто, вся лестница открытий пройдена, кот уже сказал про свободу. */
async function afterLadder(page) {
  await UI(page, () => {
    const g = window.__witch.game;
    g.data.worldState.masteredGlades.push('glade_1');
    (g.data.worldState.awakenedGlades ||= []).push('glade_1');
    g.data.worldState.defeatedGuards = { ...(g.data.worldState.defeatedGuards || {}), glade_1: { guard_1: true } };
    g.data.units.fam_hedgehog = { ...(g.data.units.fam_hedgehog || {}), unlocked: true };
    g.data.story.clues.push('clue_frost_in_oven', 'clue_seal_stone', 'clue_thorns_soot');
    g.data.story.flags.ritual_done = true;
    g.data.story.flags.verdict_done = true;
    g.data.casesCompleted.push('case_hearth_ember');
    g.data.heroLevel = 16;
    g.data.coins = 20000;
    for (const id of ['powers', 'hunt', 'garden', 'frol', 'requests', 'tower', 'depth']) { g.ladder.seen[id] = true; g.ladder.first[id] = true; }
    for (const id of ['ladder_powers', 'ladder_hunt', 'ladder_garden', 'ladder_frol', 'ladder_requests', 'ladder_tower', 'ladder_depth', 'free_roam']) g.takeStoryLine(id);
    window.__witch.state.markEvent('fire_gate_open');
    window.__witch.settings.set('hints', false);
    window.__witch.tutorial.hide();
    window.__game.scene.getScene('ExplorationScene').combatBlockedUntil = 1e12;   // кошмары не нападают, пока ходим по краю
    g._emit('case_completed', { caseId: 'case_hearth_ember' });
  });
}
const win = (g, gladeId, guardId) => g.act('combat_result', { meta: { mode: 'glade', gladeId, guardId }, result: { victory: true, enemiesDefeated: 1 } });

async function fullPath(page, shot) {
  await skipPrologue(page, 'village');
  await page.waitForTimeout(800);
  await afterLadder(page);
  await goTo(page, 'ch1_agafya', 160);
  await until(page, 'герой вошёл в деревню, дело Агафьи доступно', () =>
    window.__game.scene.getScene('ExplorationScene').zone?.id === 'village'
    && window.__witch.game.storyStep?.id === 'g2_open', null);

  // Дело №2: кот про Агафью, «!» над ней, её беда — дело открыто
  await lineMatching(page, /Агафья машет/);
  await until(page, '«!» над Агафьей', () => !!window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === 'ch1_agafya')?.bang, null);
  await page.waitForTimeout(600);
  await shot('next-finale-agafya-bang');
  await dropBanner(page);
  assert.equal(await touch(page, 'ch1_agafya'), 'Выслушать');
  await until(page, 'беда Агафьи', () => window.__game.scene.getScene('UIScene').modal?.opts?.title === 'Агафья', null);
  const talk = await dialog(page);
  assert.match(talk.text, /Дело №2/);
  assert.deepEqual(talk.buttons, ['Найду вора', 'Потом']);
  await shot('next-finale-agafya-case');
  assert.ok(await press(page, 'Найду вора'));
  await until(page, 'дело №2 открыто', () => window.__witch.game.storyFlag('case_2_opened'), null);
  await until(page, '«!» погас', () => !window.__game.scene.getScene('ExplorationScene').objects.find((o) => o.id === 'ch1_agafya')?.bang, null);
  console.log('  ✓ Дело №2: кот зовёт к Агафье, «!» над ней, её беда — дело открыто');

  // Лиса в янтаре: неудачная попытка ничего не тратит, освобождение требует выбора.
  await goTo(page, 'g2b_amber', 120);
  await dropBanner(page);
  assert.equal(await touch(page, 'g2b_amber'), 'Освободить');
  assert.ok(await press(page, 'Ударить по янтарю'));
  assert.ok(!await UI(page, () => window.__witch.game.data.units.fam_fox?.unlocked));
  await page.waitForTimeout(500);
  await touch(page, 'g2b_amber');
  assert.ok(await press(page, 'Огнём согреть смолу'));
  assert.ok(await UI(page, () => window.__witch.game.data.units.fam_fox?.unlocked));

  // Поляна 2: Медведь повержен — Телекинез; камень у гриба-великана открывает Сердце
  await UI(page, (w) => {
    const g = window.__witch.game;
    for (const c of ['clue_basket_tracks', 'clue_spore_trail', 'clue_seal_mushroom']) g.act('collect_clue', { clueId: c });
    (new Function('g', `return (${w})(g, 'glade_2', 'guard_2')`))(g);
  }, win.toString());
  assert.ok(await UI(page, () => window.__witch.game.powerLevel('telekinesis') >= 1), 'Телекинез от Медведя');
  await goTo(page, 'g2c_stone', 150);
  await page.waitForTimeout(700);
  await dropBanner(page);
  await shot('next-finale-stone');
  assert.equal(await touch(page, 'g2c_stone'), 'Поднять');
  assert.ok(!await UI(page, () => window.__witch.game.storyFlag('g2_stone_lifted')));
  assert.ok(await press(page, 'Телекинезом поднять вверх'));
  await until(page, 'камень поднят', () => window.__witch.game.storyFlag('g2_stone_lifted'), null);
  await page.waitForTimeout(1600);
  await shot('next-finale-stone-lifted');
  await goTo(page, 'g2c_heart', 150);
  await dropBanner(page);
  await touch(page, 'g2c_heart');
  assert.ok(await press(page, 'Телекинезом вытянуть нить'));
  assert.equal(await UI(page, () => window.__witch.game.storyStep?.id), 'g2_verdict', 'плита не обязательна');
  console.log('  ✓ Поляна 2: Телекинез от Медведя, камень у гриба отлетает — Сердце тропы открыто');

  // Плита на опушке: тайник Ясны
  await goTo(page, 'g1_slab', 140);
  await page.waitForTimeout(600);
  await dropBanner(page);
  const dust = await UI(page, () => window.__witch.game.itemQty('rune_dust'));
  assert.equal(await touch(page, 'g1_slab'), 'Поднять');
  assert.ok(await press(page, 'Поднять Телекинезом'));
  await until(page, 'плита поднята', () => window.__witch.game.storyFlag('slab_glade_1'), null);
  assert.equal(await UI(page, () => window.__witch.game.itemQty('rune_dust')), dust + 8, 'тайник под плитой');
  await page.waitForTimeout(1600);
  await shot('next-finale-slab');
  console.log('  ✓ Опушка: плита поднята Телекинезом, под ней тайник');

  // Поляны 2–4 (состояние) → письмо Ясны у колеса мельницы
  await UI(page, (w) => {
    const g = window.__witch.game;
    const win = new Function('g', 'a', 'b', `return (${w})(g, a, b)`);
    const brew = (p) => { for (const [k, v] of Object.entries(g.cfg.potions[p].ingredients)) g.addItem(k, v); g.act('queue_potion', { potionId: p }); };
    g.act('choose_suspect', { caseId: 'case_invisible_thief', suspectId: 'sporelings' });
    brew('det_insight'); g.act('close_story_case', { caseId: 'case_invisible_thief' });
    g.act('open_story_case', { caseId: 'case_lying_miller_hand' });
    for (const c of ['clue_boat_knot', 'clue_night_boat', 'clue_golden_flour']) g.act('collect_clue', { clueId: c });
    g.act('free_zone_familiar', { zoneId: 'glade_3_b' });
    win(g, 'glade_3', 'guard_3');
    g.act('awaken_glade', { gladeId: 'glade_3' });
    if (g.storyStep?.id !== 'g3_verdict') throw new Error('Горячий ключ не должен блокировать расследование');
    g.act('choose_suspect', { caseId: 'case_lying_miller_hand', suspectId: 'slept' });
    brew('det_truth'); g.act('close_story_case', { caseId: 'case_lying_miller_hand' });
    g.act('open_story_case', { caseId: 'case_poisoned_well' });
    for (const c of ['clue_torn_sacks', 'clue_miller_ledger', 'clue_seal_wheel']) g.act('collect_clue', { clueId: c });
    g.act('free_zone_familiar', { zoneId: 'glade_4_b' });
    win(g, 'glade_4', 'guard_4');
  }, win.toString());
  await goTo(page, 'g4c_heart', 155);
  await dropBanner(page);
  await touch(page, 'g4c_heart');
  assert.ok(await press(page, 'Взять с неё слово'));
  await page.waitForTimeout(700);
  assert.equal(await UI(page, () => window.__witch.game.storyStep?.id), 'g4_ritual', 'ритуал не запускается автоматически');
  await touch(page, 'g4c_heart');
  assert.ok(await press(page, 'Вихрем повернуть вспять'));
  assert.equal(await UI(page, () => window.__witch.game.storyStep?.id), 'g4_letter');
  await goTo(page, 'yasna_letter', 120);
  await until(page, 'письмо у колеса', () => { const o = window.__game.scene.getScene('ExplorationScene').objects.find((x) => x.id === 'yasna_letter'); return o?.sprite?.visible; }, null);
  await page.waitForTimeout(600);
  await dropBanner(page);
  await shot('next-finale-letter-world');
  assert.equal(await touch(page, 'yasna_letter'), 'Прочесть');
  await page.locator('#v2-ui .nx-letter').waitFor({ timeout: T });
  assert.match(await page.locator('#v2-ui .nx-letter').innerText(), /Не ищи меня/);
  await shot('next-finale-letter');
  await page.locator('#v2-ui [data-act="close-modal"]').first().click();
  await until(page, 'письмо прочитано', () => window.__witch.game.storyFlag('yasna_letter'), null);
  assert.equal(await visible(page, 'yasna_letter'), false, 'письмо ушло в Журнал');
  await lineMatching(page, /Береги кота/);
  console.log('  ✓ Поляна 4: письмо Ясны у колеса — окно письма, кот: «Береги кота»');

  // Дело №4: Очищающий отвар — в колодец деревни
  await UI(page, () => {
    const g = window.__witch.game;
    g.act('choose_suspect', { caseId: 'case_poisoned_well', suspectId: 'greed' });
    for (const [k, v] of Object.entries(g.cfg.potions.det_cleanse.ingredients)) g.addItem(k, v);
    g.act('queue_potion', { potionId: 'det_cleanse' });
  });
  await goTo(page, 'village_well', 120);
  await page.waitForTimeout(600);
  await dropBanner(page);
  await shot('next-finale-well');
  assert.equal(await touch(page, 'village_well'), 'Вылить отвар');
  await until(page, 'дело №4 закрыто', () => window.__witch.game.data.casesCompleted.includes('case_poisoned_well'), null);
  await until(page, 'Гордей благодарит', () => /закрыто/.test(window.__game.scene.getScene('UIScene').modal?.opts?.text || ''), null);
  await shot('next-finale-well-closed');
  await press(page, 'Дальше');
  console.log('  ✓ Колодец: отвар вылит, дело №4 закрыто — строка Гордея и награда');

  // Бумажная птица у колодца → свиток Мирры → итог главы
  await until(page, 'птица прилетела', () => { const o = window.__game.scene.getScene('ExplorationScene').objects.find((x) => x.id === 'mirra_scroll'); return o?.sprite?.visible && o.isAvailable(); }, null);
  await page.waitForTimeout(1800);
  await dropBanner(page);
  await shot('next-finale-bird');
  assert.equal(await touch(page, 'mirra_scroll'), 'Свиток');
  await page.locator('#v2-ui .nx-scroll').waitFor({ timeout: T });
  const scroll = await page.locator('#v2-ui .nx-scroll').innerText();
  assert.match(scroll, /Ведьма из Хижины Ясны/);
  assert.match(scroll, /— Мирра/);
  await shot('next-finale-scroll');
  await page.locator('#v2-ui [data-act="close-modal"]').first().click();
  await page.locator('#v2-ui [data-chapter-end]').waitFor({ timeout: T });
  assert.ok(await UI(page, () => window.__witch.game.chapterOneDone), 'глава пройдена');
  assert.ok(await UI(page, () => window.__witch.state.hasEvent('chapter_1_complete')), 'событие мира');
  assert.match(await page.locator('#v2-ui [data-chapter-end]').innerText(), /Глава I «Иней» пройдена/);
  await page.waitForTimeout(500);
  await shot('next-finale-chapter-end');
  console.log('  ✓ Птица у колодца, свиток Мирры, событие chapter_1_complete и итог главы');

  // Журнал: финальная цель
  await page.locator('#v2-ui [data-end-journal]').click();
  await page.locator('.nx-goal.is-main').waitFor({ timeout: T });
  assert.match(await page.locator('.nx-goal.is-main').innerText(), /Ведьмин Град/);
  const notes = page.locator('[data-chapter-notes]');
  await notes.getByText('Письмо Ясны', { exact: true }).click();
  assert.match(await notes.innerText(), /Печать изнутри/);
  await notes.getByText('По следу мотылька', { exact: true }).click();
  assert.match(await notes.innerText(), /Тень держит слово/);
  assert.match(await page.locator('[data-chapter-detours]').textContent(), /За горячим ключом/);
  await shot('next-finale-journal');
  console.log('  ✓ Журнал: «Глава I пройдена. Ведьмин Град ждёт»');
}

/** 360×640: разговор с жителем и окна финала влезают в экран. */
async function smallScreen(page, shot) {
  await skipPrologue(page, 'village');
  await page.waitForTimeout(800);
  await afterLadder(page);
  await goTo(page, 'ch1_agafya', 160);
  await dropBanner(page);
  assert.equal(await touch(page, 'ch1_agafya'), 'Выслушать');
  await until(page, 'беда Агафьи', () => window.__game.scene.getScene('UIScene').modal?.opts?.title === 'Агафья', null);
  await page.waitForTimeout(300);
  await shot('next-finale-360-agafya');
  await press(page, 'Потом');
  for (const [name, sel] of [['yasna_letter', '.nx-letter'], ['mirra_scroll', '.nx-scroll'], ['chapter_end', '[data-chapter-end]']]) {
    await UI(page, (n) => window.__nextUi.openModal(n, {}), name);
    await page.locator(`#v2-ui ${sel}`).waitFor({ timeout: T });
    await page.waitForTimeout(900);   // окно влетает (nx-letter-in)
    const f = await fits(page, `#v2-ui ${sel}`);
    assert.ok(f.ok, `окно ${name} влезает: ${f.why}`);
    const btn = name === 'chapter_end' ? '[data-end-journal]' : '[data-act="close-modal"]';
    await UI(page, (q) => document.querySelector(q)?.scrollIntoView({ block: 'center' }), `#v2-ui ${btn}`);
    await page.waitForTimeout(150);
    const b = await fits(page, `#v2-ui ${btn}`);
    assert.ok(b.ok, `кнопка окна ${name} видна: ${b.why}`);
    await shot(`next-finale-360-${name}`);
    await UI(page, () => window.__nextUi.closeModal());
  }
  console.log('  ✓ 360×640: разговор с Агафьей, письмо, свиток и итог главы влезают, кнопки видны');
}

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await fullPath(page, shot);
});
await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await smallScreen(page, shot);
}, { viewport: { width: 360, height: 640 } });
console.log('\n✓ Этап 11: поляны 2–4 и финал главы в браузере');
