#!/usr/bin/env node
/** npm run build && node tests/e2e/next-chapter-guard.mjs — живая учебная пауза и повтор на 360×640. */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue, openCombatPrep } from './next-harness.mjs';

// Для длинных промежутков между касаниями ускоряем только часы штатного симулятора.
async function advance(page, stop) {
  return page.evaluate((until) => {
    const cs = window.__game.scene.getScene('CombatScene');
    const e = cs.engine;
    for (let n = 0; !e.finished && n < 1200; n++) {
      if (e.pendingCard) {
        const c = e.pendingCard;
        if (until === c.kind) return c.kind;
        const id = c.kind === 'low' ? 'shield_all' : c.kind === 'wave' ? 'focus_back' : 'interrupt';
        e.chooseCard(c.options.find(o => o.id === id)?.id || c.options[0].id);
      }
      if (n % 5 === 0 && until !== 'loss') {
        const alive = e.enemies.filter(u => u.alive);
        const tag = alive.find(u => e._findReaction('spell_fire', u));
        const target = tag || alive.find(u => u.row === 'back') || alive[0];
        if (e.openBud && e.playerSparks) e.queueAction({ type: 'spell', id: 'spell_fire_bud', targetIdx: e.openBud.slotIdx });
        else if (e.charms >= 10) e.queueAction({ type: 'charms' });
        else if (target && e.playerSparks && (tag || e.playerSparks >= 2)) e.queueAction({ type: 'spell', id: 'spell_fire', targetIdx: target.slotIdx });
      }
      e.step();
    }
    return e.getResult().victory ? 'victory' : 'loss';
  }, stop);
}

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await skipPrologue(page);
  const ui = page.locator('#v2-ui');
  const enter = async () => {
    await ui.locator('[data-act=prep-go]').tap();
    await page.waitForFunction(() => { const cs = window.__game.scene.getScene('CombatScene'); return cs?.engine && !cs.paused && cs.meta.prepDone; });
    const party = await page.evaluate(() => window.__game.scene.getScene('CombatScene').engine.players.filter(u => !u.isHero).map(u => u.id));
    assert.deepEqual(party, ['fam_badger']);
  };
  const end = async () => {
    await ui.locator('[data-act=combat-continue]').waitFor({ timeout: 20000 });
    assert.equal(await ui.locator('[data-replay]').getAttribute('data-replay'), 'verified');
    const cta = await ui.locator('[data-act=combat-continue]').boundingBox();
    assert.ok(cta && cta.y >= 0 && cta.y + cta.height <= 640, 'кнопка продолжения не должна уходить за край');
  };

  await openCombatPrep(page, 'g1a_group_2');
  assert.match(await ui.innerText(), /Опыт \+30 · Рунная пыль \+1 · Монеты \+20/);
  assert.match(await ui.innerText(), /зелёный бутон/);
  const go = await ui.locator('[data-act=prep-go]').boundingBox();
  const pots = await ui.locator('[data-prep-potion]').all();
  assert.ok(pots.length >= 2, 'без зелья и с дымовой склянкой');
  for (const pot of pots) {
    const box = await pot.boundingBox();
    assert.ok(box && box.y + box.height <= go.y, 'выбор зелья не перекрыт кнопкой входа в бой');
  }
  await shot('next-combat-bud-prep');
  await enter();
  await page.waitForFunction(() => window.__game.scene.getScene('CombatScene').coachPhase === 'bud', null, {timeout: 30000});
  const bud = await page.evaluate(() => {
    const cs = window.__game.scene.getScene('CombatScene');
    const { x, y } = cs.enemyViews.find(v => v.bud?.visible).bud;
    const c = cs.cameras.main;
    const canvas = cs.game.canvas;
    const b = canvas.getBoundingClientRect();
    return {
      x: b.left + (c.x + (x - c.worldView.x) * c.zoom) * b.width / canvas.width,
      y: b.top + (c.y + (y - c.worldView.y) * c.zoom) * b.height / canvas.height,
      t: cs.engine.time,
    };
  });
  assert.match(await ui.innerText(), /Бутон лечит куст/);
  await shot('next-combat-bud-tap');
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.__game.scene.getScene('CombatScene').engine.time), bud.t);
  await page.touchscreen.tap(bud.x, bud.y);
  await page.waitForFunction(() => window.__game.scene.getScene('CombatScene').engine.stats.budsBurned === 1, null, {timeout: 5000});
  assert.match(await ui.innerText(), /Лечение сорвано/);
  await shot('next-combat-bud-scorched');
  assert.equal(await advance(page), 'victory');
  await end();
  assert.equal(await page.evaluate(() => window.__witch.game.storyFlag('budLesson')), true);
  await ui.locator('[data-act=combat-continue]').tap();
  await page.waitForFunction(() => window.__game.scene.isActive('ExplorationScene') && window.__game.scene.isActive('UIScene'));
  console.log('  ✓ Живое касание бутона: время остановлено, лечение прервано, повтор совпал.');

  await openCombatPrep(page, 'guard_1');
  assert.equal(await ui.locator('[data-act=prep-quick]').count(),0);
  assert.match(await ui.innerText(), /Уголёк Тихона и «Поджог»/);
  assert.match(await ui.innerText(), /зелёный бутон/);
  assert.equal(await page.evaluate(() => window.__witch.game.hasIgnition), false);
  await shot('next-combat-guardian-prep');
  await enter();
  assert.equal(await advance(page, 'loss'), 'loss');
  await end();
  await shot('next-combat-guardian-loss');
  assert.match(await ui.innerText(), /Книга → Отряд → портрет Барсука: «Моховая подушка»/);
  assert.doesNotMatch(await ui.innerText(), /срочная акция|Купи|Спорик/);
  assert.equal(await page.evaluate(() => window.__witch.game.hasIgnition), false);
  // Отдельный стенд у стража: Огонь III, одна вещь Барсука. Собираемость доказана логическим тестом.
  await page.evaluate(() => {
    const g = window.__witch.game;
    g.data.heroLevel = 3;
    g.unlockPower('fire', 3);
    g.data.units.fam_badger.level = 2;
    g.data.units.fam_badger.cauldronSlots[0] = true;
    g.addItem('amber_resin', g.bagFree());
  });
  await ui.locator('[data-act=combat-retry]').tap();
  await enter();
  assert.equal(await advance(page, 'wave'), 'wave');
  await ui.locator('[data-card-opt=focus_back]').waitFor({ timeout: 20000 });
  await shot('next-combat-guardian-turn');
  await ui.locator('[data-card-opt=focus_back]').tap();
  assert.equal(await page.evaluate(() => window.__game.scene.getScene('CombatScene').engine.playerFocus), 'back');
  assert.equal(await advance(page), 'victory');
  await end();
  await shot('next-combat-guardian-end');
  assert.match(await ui.innerText(), /Пыль стража сохранена сверх лимита/);
  assert.match(await ui.innerText(), /Враг горит ещё 4 секунды/);
  assert.deepEqual(await page.evaluate(() => {
    const g = window.__witch.game;
    return [g.hasIgnition, g.powerLevel('fire'), g.combatCfg().spells.spell_fire.burnSec];
  }), [true, 3, 4]);
  console.log('  ✓ Сборы, карта решения, сохранённая пыль и повтор на 360×640');
}, { viewport: {width:360,height:640} });
