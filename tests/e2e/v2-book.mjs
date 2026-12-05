#!/usr/bin/env node
/**
 * tests/e2e/v2-book.mjs — HUD как в основной игре (портрет — профиль героя, «Журнал», «Меню»), «Что дальше», кот в углу
 * и окна Книги Ясны.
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
  for (const sel of ['.v2-hud-portrait', '.v2-hud-level', '.v2-hud-res', '[data-act="open-book"]', '[data-act="open-menu"]']) {
    assert.equal(await page.locator(sel).count(), 1, `HUD: ${sel}`);
  }
  console.log('  ✓ HUD как в основной игре: портрет, уровень, валюты, «Журнал», «Меню» и «Что дальше»');

  // Как в основной игре: портрет — профиль героя, «Журнал» — сюжет и дела, «Меню» — остальные разделы
  await page.click('[data-act="open-book"]');
  await page.waitForSelector('.v2-book[data-book-group="journal"]');
  const tabs = await page.$$eval('[data-book-tab]', (els) => els.map((e) => e.dataset.bookTab));
  assert.ok(!tabs.includes('tasks'), 'пустая закладка «Задания» не показана');
  assert.ok(!tabs.includes('settings') && !tabs.includes('hero'), 'в Журнале только сюжет и дела');
  assert.equal(await page.locator('[data-book-page="story"]').count(), 1, 'Журнал открывается на истории');
  await shot('book_journal');
  await page.click('[data-act="close-modal"]');

  await page.click('[data-act="open-hero"]');
  await page.waitForSelector('.v2-book[data-book-group="hero"]');
  const heroTabs = await page.$$eval('[data-book-tab]', (els) => els.map((e) => e.dataset.bookTab));
  assert.deepEqual(heroTabs, ['hero', 'familiars'], 'профиль героя: ступени героя и фамильяры');
  assert.match(await page.textContent('.v2-book-title'), /Профиль героя/);
  await shot('book_hero');
  await page.click('[data-act="close-modal"]');

  await page.click('[data-act="open-menu"]');
  await page.waitForSelector('.v2-menu-panel');
  const items = await page.$$eval('[data-menu]', (els) => els.map((e) => e.dataset.menu));
  for (const id of ['map', 'familiars', 'herbal', 'bestiary', 'settings']) assert.ok(items.includes(id), `в меню есть ${id}`);
  assert.ok(!items.includes('arena'), 'Круг ведьм — после главы 1');
  await shot('book_menu');
  for (const id of ['familiars', 'herbal', 'bestiary', 'settings']) {
    if (!(await page.locator('.v2-menu-panel').count())) await page.click('[data-act="open-menu"]');
    await page.click(`[data-menu="${id}"]`);
    await page.waitForSelector(`.v2-book.is-single[data-book-group="${id}"]`);
    assert.equal(await page.locator('[data-book-tab]').count(), 0, `${id}: окно одного раздела без закладок`);
    await shot(`book_menu_${id}`);
    await page.click('[data-act="close-modal"]');
  }
  await page.click('[data-act="open-menu"]');
  await page.click('[data-act="open-menu"]');
  assert.equal(await page.locator('.v2-menu-panel').count(), 0, 'повторное касание «Меню» закрывает меню');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.v2-menu-panel').count(), 1, 'Esc открывает меню');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.v2-menu-panel').count(), 0, 'Esc закрывает меню');
  console.log('  ✓ Портрет — профиль героя, «Журнал», «Меню» с разделами (касание и Esc)');

  await page.click('[data-act="open-hero"]');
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

  assert.match(await page.textContent('.v2-next-goal'), /печь Тихона/, 'после пролога цель — деревня');
  await page.click('[data-act="next-goal"]');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('MapScene'), null, { timeout: 8000 });
  console.log('  ✓ «Что дальше» ведёт в деревню');
  await open('?preset=in_village&go=village', 'MapScene');
  assert.match(await page.textContent('.v2-next-goal'), /кокон/);
  await page.click('[data-act="next-goal"]');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('MapScene'), null, { timeout: 8000 });
  console.log('  ✓ «Что дальше» ведёт на поляну');

  await open('?preset=after_glade_1&go=hub');
  await page.click('[data-act="open-book"]');
  const tabs2 = await page.$$eval('[data-book-tab]', (els) => els.map((e) => e.dataset.bookTab));
  assert.ok(tabs2.includes('cases'), 'после поляны появились Дела');
});
console.log('\n✓ Книга Ясны и HUD работают.');
