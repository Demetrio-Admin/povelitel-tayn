#!/usr/bin/env node
/**
 * tests/e2e/next-combat.mjs — новая версия, этап 1: враг в мире ведёт в бой прототипа.
 * Мир → «Сборы» (враги, сила отряда, Барсук) → бой (герой и Барсук против кошмаров) → «Победа!» с добычей →
 * снова мир: враг побеждён, монеты и опыт в HUD, интерфейс мира вернулся.
 *   npm run build && node tests/e2e/next-combat.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await skipPrologue(page);   // этап 8: пролог проверяет next-prologue.mjs
  await page.waitForTimeout(800);
  // этап 7: кошмары первого участка Поляны 1 (бой участка: группа уходит до возвращения)
  await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); s.startCombat(s.enemies.find((e) => e.id === 'g1a_group_1')); });
  await page.waitForFunction(() => window.__game.scene.isActive('CombatScene'), null, { timeout: 20000 });
  await page.locator('#v2-ui >> text=В бой!').waitFor({ timeout: 15000 });
  const prep = await page.locator('#v2-ui').innerText();
  assert.match(prep, /Сборы: Ручей у опушки/);
  assert.match(prep, /Колючий куст-воришка/);
  assert.match(prep, /Отряд \(2\/2\)/);   // этап 8: Барсук с крыльца и зверь из Лунного колодца
  assert.equal(await page.evaluate(() => window.__game.scene.isSleeping('UIScene')), true, 'интерфейс мира спит во время боя');
  console.log('  ✓ «Сборы»: враги прототипа, отряд с Барсуком, интерфейс мира спрятан');
  await shot('next-combat-prep');
  await page.locator('#v2-ui >> text=В бой!').click();
  await page.waitForFunction(() => { const cs = window.__game.scene.getScene('CombatScene'); return cs?.engine && !cs.paused; }, null, { timeout: 15000 });
  const units = await page.evaluate(() => window.__game.scene.getScene('CombatScene').engine.players.map((u) => u.id));
  assert.ok(units.includes('fam_badger'), `Барсук в бою: ${units.join(', ')}`);
  await shot('next-combat-fight');
  // Доигрываем бой движком (карты паузы — надёжный вариант): итог показывает сама сцена
  await page.evaluate(() => {
    const cs = window.__game.scene.getScene('CombatScene');
    for (let n = 0; !cs.engine.finished && n < 20000; n++) {
      const c = cs.engine.pendingCard;
      if (c) { cs.engine.chooseCard((c.options.find((o) => o.risk === 'safe') || c.options[0]).id); cs.cardShown = false; }
      cs.engine.step();
    }
  });
  await page.locator('#v2-ui >> text=Победа!').waitFor({ timeout: 10000 });
  const res = await page.locator('#v2-ui').innerText();
  assert.match(res, /Монеты/);
  assert.match(res, /Опыт/);
  console.log('  ✓ бой прототипа доигран: «Победа!», монеты и опыт');
  await shot('next-combat-victory');
  await page.locator('#v2-ui button', { hasText: 'Продолжить' }).click();
  await page.waitForFunction(() => window.__game.scene.isActive('ExplorationScene') && window.__game.scene.isActive('UIScene'), null, { timeout: 10000 });
  const st = await page.evaluate(() => ({
    gone: !window.__witch.game.groupReady('glade_1_a', 'g1a_group_1'),
    hidden: window.__game.scene.getScene('ExplorationScene').enemies.find((e) => e.id === 'g1a_group_1').defeated,
    coins: window.__witch.game.data.coins, ui: document.querySelector('#v2-ui').innerText.trim(),
  }));
  assert.ok(st.gone && st.hidden, 'группа участка побеждена и ушла до возвращения');
  assert.ok(st.coins > 0, 'монеты пришли');
  assert.equal(st.ui, '', 'слой боя убран');
  console.log('  ✓ снова мир: враг побеждён, монеты у героини, слой боя убран');
  await shot('next-combat-back');
});
console.log('\n✓ Этап 1: бой прототипа в мире');
