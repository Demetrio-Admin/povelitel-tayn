#!/usr/bin/env node
/**
 * tests/e2e/next-growth.mjs — новая версия, этап 2: рост отряда поверх мира основной игры.
 * Меню → «Фамильяры» (Книга прототипа) → карточка Барсука → вещь ранга варится в ячейке; котёл в доме открывает
 * Котёл прототипа (зелья, лакомства, вещи ранга); Esc закрывает окно, ввод в мире снова работает.
 *   npm run build && node tests/e2e/next-growth.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser } from './next-harness.mjs';

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await page.waitForTimeout(800);
  // запас на одну вещь ранга
  await page.evaluate(() => { const g = window.__witch.game; g.data.coins = 500; g.addItem('lunar_herb', 10); g.addItem('rune_dust', 10); g._emit(); });
  await page.evaluate(() => window.__game.scene.getScene('UIScene').openMenu());
  const menuLabels = await page.evaluate(() => window.__game.scene.getScene('UIScene').modal.items.map((i) => i.item.label));
  assert.ok(menuLabels.includes('Фамильяры') && !menuLabels.includes('Банк'), `меню: ${menuLabels.join(', ')}`);
  await shot('next-growth-menu');
  await page.evaluate(() => { const u = window.__game.scene.getScene('UIScene'); u.onMenuItem(u.modal.items.find((i) => i.item.id === 'familiars').item); });
  await page.locator('[data-fam-card="fam_badger"]').waitFor({ timeout: 5000 });
  assert.equal(await page.evaluate(() => window.__witch.modalOpen), true, 'окно прототипа останавливает ввод в мире');
  console.log('  ✓ Меню → «Фамильяры»: Книга прототипа поверх мира');
  await page.locator('[data-fam-card="fam_badger"]').click();
  await page.locator('[data-fam-brew]').first().waitFor({ timeout: 5000 });
  await shot('next-growth-card');
  const before = await page.evaluate(() => window.__witch.game.data.units.fam_badger.cauldronSlots.filter(Boolean).length);
  await page.locator('[data-fam-brew]').first().click();
  const after = await page.evaluate(() => window.__witch.game.data.units.fam_badger.cauldronSlots.filter(Boolean).length);
  assert.equal(after, before + 1, 'вещь ранга сварилась в ячейке');
  console.log('  ✓ Карточка Барсука: вещь ранга сварилась');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__nextUi.modal && !window.__witch.modalOpen, null, { timeout: 3000 });
  assert.equal(await page.evaluate(() => !!window.__game.scene.getScene('UIScene').modal), false, 'Esc не открыл меню основной игры');
  console.log('  ✓ Esc закрыл окно, меню основной игры не открылось');
  // котёл в доме → Котёл прототипа
  await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); const c = s.objects.find((o) => o.markerIcon === 'icon_alchemy'); c.interact(); });
  await page.locator('#v2-ui .v2-tab', { hasText: 'Лакомства' }).waitFor({ timeout: 5000 });
  const tabs = await page.locator('#v2-ui .v2-tab').allInnerTexts();
  assert.deepEqual(tabs, ['Зелья', 'Лакомства', 'Вещи ранга']);
  console.log('  ✓ Котёл в доме: зелья, лакомства, вещи ранга');
  await shot('next-growth-cauldron');
});
console.log('\n✓ Этап 2: рост отряда');
