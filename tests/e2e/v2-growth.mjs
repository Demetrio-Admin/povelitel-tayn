#!/usr/bin/env node
/**
 * tests/e2e/v2-growth.mjs — этап 7 в браузере: Башня снов на 100 этажей, страница дневника Ткача,
 * Лавка знаков, глубина сна и бой с вожаком, Разломы сна, профиль и рейтинг в Книге.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

await withV2Browser(async ({ page, open, shot }) => {
  const closeDlg = async () => { const b = page.locator('[data-act="dlg-close"]'); if (await b.count()) await b.click().catch(() => {}); };

  await open('?preset=after_glade_1');
  await page.waitForTimeout(600);
  await closeDlg();

  // Башня: 100 этажей, этаж 26+ доступен после 25-го, дневник открыт
  await page.evaluate(() => {
    const gs = window.__koldovstvoV2.state;
    for (let f = 1; f <= 26; f++) gs.applyCombatOutcome({ mode: 'tower', floor: f }, { victory: true, actionsLog: [], stats: {} });
    window.__koldovstvoV2.ui.openModal('map_tower', { tab: 'tower' });
  });
  await page.waitForSelector('[data-floor-row="27"]', { timeout: 5000 });
  assert.match(await page.locator('.v2-modal-body .v2-card b').first().textContent(), /26 \/ 100/);
  await shot('growth_01_tower');
  await page.click('[data-diary="10"]');
  await page.waitForSelector('.v2-diary-sheet', { timeout: 3000 });
  assert.match(await page.locator('.v2-diary-sheet').textContent(), /Ясна/);
  await shot('growth_02_diary');
  await page.click('.v2-diary-sheet [data-act="close-modal"]');
  await page.waitForSelector('[data-weaver-diary]', { timeout: 3000 });
  console.log('  ✓ Башня: 26 / 100, страница дневника Ткача читается');

  await page.click('[data-tower-floor="27"]');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('CombatScene'), null, { timeout: 8000 });
  assert.equal(await page.evaluate(() => window.__koldovstvoV2.game.scene.getScene('CombatScene').meta.floor), 27);
  console.log('  ✓ Этаж 27 запускает бой');

  // Глубина сна и вожак на карте края
  await open('?preset=after_glade_1');
  await page.waitForTimeout(600);
  await closeDlg();
  await page.evaluate(() => window.__koldovstvoV2.ui.openModal('map_tower', { tab: 'map' }));
  await page.waitForSelector('[data-depth-glade="glade_1"]', { timeout: 5000 });
  assert.equal(await page.locator('[data-depth="glade_1:2"]').isDisabled(), true);
  await shot('growth_03_depth');
  await page.click('[data-leader="glade_1"]');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('CombatScene'), null, { timeout: 8000 });
  const lead = await page.evaluate(() => window.__koldovstvoV2.game.scene.getScene('CombatScene').meta);
  assert.equal(lead.mode, 'leader');
  assert.equal(lead.guardLevel, 7);
  console.log('  ✓ Глубина сна I–V на карте, вожак запускает бой');

  // Разломы: вкладка открывается «Лучшей победой» 15
  await open('?preset=after_glade_1');
  await page.waitForTimeout(600);
  await closeDlg();
  await page.evaluate(() => {
    window.__koldovstvoV2.state.recordVictory(15, 'тест');
    window.__koldovstvoV2.ui.openModal('map_tower', { tab: 'rift' });
  });
  await page.waitForSelector('[data-rift-level="1"]', { timeout: 5000 });
  await shot('growth_04_rift');
  await page.click('[data-rift-level="1"]');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('CombatScene'), null, { timeout: 8000 });
  const rift = await page.evaluate(() => window.__koldovstvoV2.game.scene.getScene('CombatScene').meta);
  assert.equal(rift.mode, 'rift');
  assert.equal(rift.riftTraits.length, 2);
  console.log('  ✓ Разломы: уровень 1 со свойствами недели');

  // Профиль и рейтинг в Книге
  await open('?preset=after_glade_1');
  await page.waitForTimeout(600);
  await closeDlg();
  await page.evaluate(() => window.__koldovstvoV2.ui.openBook('hero'));
  await page.waitForSelector('[data-profile]', { timeout: 5000 });
  assert.match(await page.locator('[data-profile]').textContent(), /Лучшая победа7/);
  assert.match(await page.locator('[data-rating]').textContent(), /Сильнейшие ведьмы края/);
  await page.locator('[data-rating]').scrollIntoViewIfNeeded();
  await shot('growth_05_profile');
  console.log('  ✓ Книга: профиль с «Лучшей победой» и рейтинг');
});

console.log('✓ e2e этапа 7 пройден');
