#!/usr/bin/env node
/**
 * tests/e2e/v2-familiars.mjs — этап 2: карточка фамильяра в Книге (стихия, путь, уровень, лакомства,
 * 6 вещей ранга, «Обряд», связки) и бой отрядом из 4 фамильяров.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

await withV2Browser(async ({ page, open, shot }) => {
  await open('?preset=rich&go=hub');
  await page.waitForSelector('[data-act="open-book"]');
  await page.click('[data-act="open-book"]');
  await page.click('[data-book-tab="familiars"]');
  const cards = await page.locator('[data-fam-card]').count();
  assert.equal(cards, 16, 'в Книге 16 фамильяров');
  await shot('fam_01_grid');
  await page.click('[data-fam-card="fam_badger"]');
  await page.waitForSelector('[data-fam-detail="fam_badger"]');
  assert.equal(await page.locator('.v2-rank-slot').count(), 6, '6 вещей ранга');
  assert.match(await page.textContent('.v2-fam-detail'), /Заслон/);
  await shot('fam_02_card');
  await page.click('[data-fam-brew="0"]');
  assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_badger.cauldronSlots[0]), true);
  console.log('  ✓ Карточка: особый приём, 6 вещей ранга, варка ячейки');

  await page.evaluate(() => { const s = window.__koldovstvoV2.state; s.data.inventory.treat_honey_cake = 3; window.__koldovstvoV2.ui.render(); });
  await page.click('[data-feed-treat="treat_honey_cake"]');
  assert.ok(await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_badger.level) > 1);
  console.log('  ✓ Лакомство поднимает уровень фамильяра');

  await page.click('[data-fam-back]');
  await page.click('[data-book-tab="hero"]');
  assert.match(await page.textContent('.v2-hero-level'), /Уровень героя 20/);
  console.log('  ✓ Уровень героя на странице «Силы»');

  await page.evaluate(() => {
    const s = window.__koldovstvoV2.state;
    s.data.squadSlots = ['fam_badger', 'fam_stone_turtle', 'fam_shadow_bat', 'fam_leshy'];
    s.data.squadFamiliarCap = 4;
    s.save();
  });
  await open('?go=combat:glade_3', 'CombatScene');
  await page.waitForTimeout(2500);
  const n = await page.evaluate(() => window.__koldovstvoV2.game.scene.getScene('CombatScene')?.engine?.players?.length);
  assert.equal(n, 5, 'герой и 4 фамильяра в бою');
  await shot('fam_03_combat4');
  console.log('  ✓ Бой: отряд из 4 фамильяров');
});
