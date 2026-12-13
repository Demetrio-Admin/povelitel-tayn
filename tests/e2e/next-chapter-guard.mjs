#!/usr/bin/env node
/** npm run build && node tests/e2e/next-chapter-guard.mjs — боевая пауза и сохранённая пыль на 360×640. */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';
await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await skipPrologue(page);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const s = window.__game.scene.getScene('ExplorationScene');
    const g = window.__witch.game;
    g.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' });
    g.data.heroLevel = 5;
    g.addItem('amber_resin', g.bagFree());
    s.combatBlockedUntil = 0;
    s.startCombat(s.enemies.find((e) => e.id === 'guard_1'));
  });
  const ui = page.locator('#v2-ui');
  await ui.locator('[data-act=prep-go]').waitFor({ timeout: 30000 });
  assert.equal(await ui.locator('[data-act=prep-quick]').count(),0);
  assert.match(await ui.innerText(), /Уголёк Тихона и «Поджог»/);
  assert.match(await ui.innerText(), /Огнём по спорам/);
  assert.equal(await page.evaluate(() => window.__witch.game.hasIgnition), false);
  await shot('next-combat-guardian-prep');
  await ui.locator('[data-act=prep-go]').click();
  await page.waitForFunction(() => { const cs = window.__game.scene.getScene('CombatScene'); return cs?.engine && !cs.paused; });
  await page.evaluate(() => {
    const e = window.__game.scene.getScene('CombatScene').engine;
    for (let n=0;!e.finished && !e.pendingCard && n<1000;n++) e.step();
  });
  await ui.locator('[data-card-opt=focus_back]').waitFor({ timeout: 20000 });
  await shot('next-combat-guardian-turn');
  await ui.locator('[data-card-opt=focus_back]').click();
  assert.equal(await page.evaluate(() => window.__game.scene.getScene('CombatScene').engine.playerFocus), 'back');
  await page.evaluate(() => {
    const e = window.__game.scene.getScene('CombatScene').engine;
    for (let n=0;!e.finished && n<1000;n++) {
      if (e.pendingCard) e.chooseCard(e.pendingCard.options[0].id);
      if (e.playerSparks) e.queueAction({ type: 'spell', id: 'spell_fire' });
      if (e.charms >= 10) e.queueAction({ type: 'charms' });
      e.step();
    }
  });
  await ui.locator('[data-act=combat-continue]').waitFor({ timeout: 20000 });
  await shot('next-combat-guardian-end');
  assert.match(await ui.innerText(), /Пыль стража сохранена сверх лимита/);
  assert.match(await ui.innerText(), /Враг горит ещё 4 секунды/);
  assert.deepEqual(await page.evaluate(() => {
    const g = window.__witch.game;
    return [g.hasIgnition, g.powerLevel('fire'), g.combatCfg().spells.spell_fire.burnSec];
  }), [true, 2, 4]);
  const cta = await ui.locator('[data-act=combat-continue]').boundingBox();
  assert.ok(cta && cta.y >= 0 && cta.y + cta.height <= 640, 'кнопка продолжения не должна уходить за край');
  assert.equal(await ui.locator('[data-replay]').getAttribute('data-replay'), 'verified');
  console.log('  ✓ Сборы, карта решения, сохранённая пыль и повтор на 360×640');
}, { viewport: {width:360,height:640} });
