#!/usr/bin/env node
/**
 * tests/e2e/next-combat.mjs — новая версия, этап 1: враг в мире ведёт в бой прототипа.
 * Мир → «Сборы» (враги, сила отряда, Барсук) → бой (герой и Барсук против кошмаров) → «Победа!» с добычей →
 * снова мир: враг побеждён, монеты и опыт в HUD, интерфейс мира вернулся.
 *   npm run build && node tests/e2e/next-combat.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue, openCombatPrep } from './next-harness.mjs';

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await skipPrologue(page);   // этап 8: пролог проверяет next-prologue.mjs
  // этап 7: кошмары первого участка Поляны 1 (бой участка: группа уходит до возвращения)
  const go = await openCombatPrep(page, 'g1a_group_1');
  const prep = await page.locator('#v2-ui').innerText();
  assert.match(prep, /Сборы: Ручей у опушки/);
  assert.match(prep, /Колючий куст-воришка/);
  assert.match(prep, /Опыт \+34 · Рунная пыль \+1 · Монеты \+28/);
  assert.match(prep, /Отряд \(2\/2\)/);   // этап 8: Барсук с крыльца и зверь из Лунного колодца
  assert.equal(await page.evaluate(() => window.__game.scene.isSleeping('UIScene')), true, 'интерфейс мира спит во время боя');
  console.log('  ✓ «Сборы»: враги прототипа, отряд с Барсуком, интерфейс мира спрятан');
  await shot('next-combat-prep');
  await go.click();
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
  const progress = await page.locator('.nx-fire-progress').innerText();
  assert.match(progress, /Опыт 34\/240/);
  assert.match(progress, /Пыль 1\/6/);
  assert.match(progress, /Монеты 28\/120/);
  console.log('  ✓ бой прототипа доигран: «Победа!», монеты и опыт');
  await shot('next-combat-victory');
  await page.locator('#v2-ui button', { hasText: 'Продолжить' }).click();
  await page.waitForFunction(() => window.__game.scene.isActive('ExplorationScene') && window.__game.scene.isActive('UIScene'), null, { timeout: 10000 });
  // Теперь после боя тот же DOM-контейнер показывает цель мира, а не пустую строку.
  const goal = page.locator('#v2-ui .nx-objective');
  await goal.waitFor({ timeout: 30000 });
  const st = await page.evaluate(() => ({
    gone: !window.__witch.game.groupReady('glade_1_a', 'g1a_group_1'),
    hidden: window.__game.scene.getScene('ExplorationScene').enemies.find((e) => e.id === 'g1a_group_1').defeated,
    coins: window.__witch.game.data.coins,
    world: window.__nextUi.mode === 'overlay' && !window.__game.scene.isActive('CombatScene'),
    leftovers: document.querySelectorAll('#v2-ui > :not(.nx-objective)').length,
  }));
  assert.ok(st.gone && st.hidden, 'группа участка побеждена и ушла до возвращения');
  assert.ok(st.coins > 0, 'монеты пришли');
  assert.ok(st.world, 'активен интерфейс мира, сцена боя завершилась');
  assert.equal(st.leftovers, 0, 'слой боя убран, в DOM осталась только цель мира');
  assert.equal(await goal.locator('b').innerText(), 'Верни огонь Тихону');
  assert.match(await goal.locator('span').innerText(), /печь/);
  assert.equal(await page.evaluate(() => window.__nextUi.worldCtx.objective().stepId), 'v1_village');
  assert.equal(await goal.locator('.nx-objective-act').innerText(), 'Путь');
  console.log('  ✓ снова мир: враг побеждён, монеты у героини, слой боя убран');
  await shot('next-combat-back');
});
console.log('\n✓ Этап 1: бой прототипа в мире');
