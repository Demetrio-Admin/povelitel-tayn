#!/usr/bin/env node
/**
 * tests/e2e/v2-decisions.mjs — этап 3: «Сборы» перед боем, карта паузы в бою, «Чары», «Что сработало»,
 * быстрая победа.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

await withV2Browser(async ({ page, open, shot }) => {
  await open('?preset=after_glade_3&go=combat:glade_4:guard_4', 'CombatScene');
  await page.waitForSelector('.v2-prep');
  const color = await page.getAttribute('[data-prep-color]', 'data-prep-color');
  assert.ok(['green', 'yellow', 'red'].includes(color));
  assert.ok(await page.locator('.v2-prep-enemy').count() >= 2, 'враги показаны');
  assert.match(await page.textContent('.v2-prep'), /ур\. 26/);
  await shot('dec_01_prep');
  console.log(`  ✓ «Сборы»: враги с уровнями, цвет «${color}», совет кота`);

  await page.click('[data-act="prep-go"]');
  await page.waitForFunction(() => {
    const sc = window.__koldovstvoV2.game.scene.getScene('CombatScene');
    return sc && !sc.paused && sc.engine?.decisions;
  });
  assert.equal(await page.locator('[data-act="charms"]').count(), 1, 'кнопка «Чары»');
  await page.evaluate(() => { window.__koldovstvoV2.game.scene.getScene('CombatScene').speedMult = 2; });
  await page.waitForSelector('.v2-pause-card', { timeout: 60000 });
  await shot('dec_02_card');
  const opts = await page.locator('[data-card-opt]').count();
  assert.ok(opts >= 2 && opts <= 3, 'на карте 2–3 варианта');
  await page.locator('[data-card-opt]').first().click();
  console.log('  ✓ Карта паузы: бой встал, выбор сделан');

  await page.evaluate(() => {
    const sc = window.__koldovstvoV2.game.scene.getScene('CombatScene');
    sc.autoEnabled = true;
    sc.engine.controlMode = 'auto';
  });
  await page.waitForSelector('[data-act="combat-continue"]', { timeout: 120000 });
  assert.equal(await page.getAttribute('[data-replay]', 'data-replay'), 'verified');
  await shot('dec_03_result');
  await page.click('[data-act="combat-continue"]');
  console.log('  ✓ Итог: повтор с картами подтверждён');

  // Быстрая победа: сильный отряд на первой поляне
  await page.evaluate(() => {
    const s = window.__koldovstvoV2.state;
    s.data.heroLevel = 40; s.data.heroAtkStage = 40;
    for (const id of s.data.squadSlots) { s.data.units[id].level = 40; s.data.units[id].rank = 'purple'; }
    s.save();
  });
  await open('?go=combat:glade_1', 'CombatScene');
  await page.waitForSelector('[data-act="prep-quick"]');
  await page.click('[data-act="prep-quick"]');
  await page.waitForSelector('[data-act="combat-continue"]');
  assert.match(await page.textContent('.v2-modal'), /Победа/);
  console.log('  ✓ Быстрая победа: сразу итог и добыча');
});
