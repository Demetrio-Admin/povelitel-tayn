#!/usr/bin/env node
/**
 * tests/e2e/v2-book.mjs — этап 1: HUD (портрет, валюты, «Что дальше», кот в углу) и Книга Ясны с закладками.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

await withV2Browser(async ({ page, open, shot }) => {
  await open('?preset=after_prologue&go=hub');
  await page.waitForSelector('[data-act="open-book"]');
  assert.equal(await page.locator('.v2-bottom-dock').count(), 0, 'семи окон в доке больше нет');
  assert.equal(await page.locator('[data-act="open-shop"]').count(), 0, 'Магазин спрятан');
  const goal = await page.textContent('.v2-next-goal');
  assert.match(goal, /Что дальше/);
  await shot('book_01_hud');
  console.log('  ✓ HUD: портрет, валюты и «Что дальше»');

  await page.click('[data-act="open-book"]');
  await page.waitForSelector('.v2-book');
  const tabs = await page.$$eval('[data-book-tab]', (els) => els.map((e) => e.dataset.bookTab));
  for (const t of ['story', 'familiars', 'herbal', 'hero', 'settings']) assert.ok(tabs.includes(t), `закладка ${t}`);
  assert.ok(!tabs.includes('tasks'), 'пустая закладка «Задания» не показана');
  for (const t of tabs) {
    await page.click(`[data-book-tab="${t}"]`);
    await page.waitForSelector(`[data-book-page="${t}"]`);
    await shot(`book_tab_${t}`);
  }
  console.log(`  ✓ Книга: ${tabs.length} закладок открываются`);

  await page.click('[data-book-tab="familiars"]');
  assert.equal(await page.locator('[data-tab="amulets"]').count(), 0, 'амулетов нет');
  await page.evaluate(() => { window.__koldovstvoV2.state.addFamiliarShards('fam_badger', 40); window.__koldovstvoV2.ui.render(); });
  assert.equal(await page.locator('.v2-book-tab .v2-dot').count() >= 1, true, 'красная точка на закладке');
  await page.click('[data-promote-star="fam_badger"]');
  assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_badger.stars), 2);
  console.log('  ✓ Фамильяры: звезда из Книги');

  await page.click('[data-act="close-modal"]');
  await page.evaluate(() => { const ui = window.__koldovstvoV2.ui; ui.lastInputAt = Date.now() - 21000; ui._tickCatPeek(); });
  await page.waitForSelector('.v2-cat-peek');
  await shot('book_02_cat_peek');
  await page.click('.v2-cat-peek');
  assert.equal(await page.locator('.v2-cat-peek').count(), 0);
  console.log('  ✓ Кот выглядывает после 20 секунд без дела и прячется по касанию');

  assert.match(await page.textContent('.v2-next-goal'), /Алтар/, 'пока Хижина не обустроена, цель — Алтарь');
  await page.click('[data-act="next-goal"]');
  await page.waitForSelector('.v2-modal');
  await page.click('[data-act="close-modal"]');
  await page.evaluate(() => {
    const gs = window.__koldovstvoV2.state;
    Object.assign(gs.data.habitChecklist, { firstSummon: true, firstCauldron: true, firstHeroAtk: true });
    gs.data.coins = 0;
    gs._emit();
  });
  assert.match(await page.textContent('.v2-next-goal'), /очаг|Поляна|поляну/i);
  await page.click('[data-act="next-goal"]');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('GladeScene'), null, { timeout: 8000 });
  console.log('  ✓ «Что дальше» ведёт на поляну');

  await open('?preset=after_glade_1&go=hub');
  await page.click('[data-act="open-book"]');
  const tabs2 = await page.$$eval('[data-book-tab]', (els) => els.map((e) => e.dataset.bookTab));
  assert.ok(tabs2.includes('cases'), 'после поляны появились Дела');
});
console.log('\n✓ Книга Ясны и HUD работают.');
