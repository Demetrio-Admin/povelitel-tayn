#!/usr/bin/env node
/**
 * tests/e2e/v2-daily.mjs — этап 6 «Каждый день» в браузере: Лавка Фрола с причала, огород,
 * Охота с тропы (бой за энергию), закладка «Задания» в Книге, каравай в деревне, шансы Колодца.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

await withV2Browser(async ({ page, open, shot }) => {
  const tapProp = async (id, dy = -30) => {
    await page.evaluate((pid) => window.__koldovstvoV2.game.scene.getScenes(true)[0]?.revealProp?.(pid), id);
    await page.waitForFunction((pid) => window.__koldovstvoV2.game.scene.getScenes(true)[0]?.stage?.props?.some((x) => x.id === pid && !x.removed), id, { timeout: 6000 });
    const pt = await page.evaluate(([pid, d]) => {
      const sc = window.__koldovstvoV2.game.scene.getScenes(true)[0];
      const p = sc.stage.props.find((x) => x.id === pid && !x.removed);
      sc.stage.placeHero?.(p.x, p.y + 140);
      return { pid, d };
    }, [id, dy]);
    await page.waitForTimeout(500);
    Object.assign(pt, await page.evaluate(({ pid, d }) => {
      const sc = window.__koldovstvoV2.game.scene.getScenes(true)[0];
      const p = sc.stage.props.find((x) => x.id === pid && !x.removed);
      const cam = sc.cameras.main;
      return { x: p.x - cam.scrollX, y: p.y + d - cam.scrollY };
    }, pt));
    const fb = await page.locator('#v2-frame').boundingBox();
    const tx = fb.x + fb.width * pt.x / 720;
    const ty = fb.y + fb.width * pt.y / 720;
    // У края карты предмет может оказаться под кнопками HUD — тогда, как игрок, жмём круглую кнопку действия
    const covered = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName !== 'CANVAS', [tx, ty]);
    if (covered) {
      await page.waitForFunction((pid) => window.__koldovstvoV2.ui.stage?.focus?.id === pid, id, { timeout: 3000 });
      await page.click('[data-act="world-action"]');
    } else {
      await page.touchscreen.tap(tx, ty);
    }
  };
  const closeDlg = async () => { const b = page.locator('[data-act="dlg-close"]'); if (await b.count()) await b.click().catch(() => {}); };
  const closeModal = async () => { const b = page.locator('[data-act="close-modal"]'); if (await b.count()) await b.first().click(); };

  await open('?preset=after_glade_1');
  await page.waitForTimeout(700);
  await closeDlg();

  // Лавка Фрола с причала
  await page.evaluate(() => { window.__koldovstvoV2.state.data.coins = 5000; });
  await tapProp('station_trader');
  await page.waitForSelector('.v2-frol-item', { timeout: 5000 });
  assert.equal(await page.locator('.v2-frol-item').count(), 6);
  await shot('daily_01_frol');
  const offer = await page.locator('[data-frol-buy]:not([disabled])').first().getAttribute('data-frol-buy');
  await page.click(`[data-frol-buy="${offer}"]`);
  const bought = await page.evaluate((id) => window.__koldovstvoV2.state.daily.frolBought[id] || 0, offer);
  assert.equal(bought, 1);
  await closeModal();
  console.log('  ✓ Лавка Фрола: полка из 6 товаров, покупка списывает лимит');

  // Огород: посадить семя
  await page.evaluate(() => { window.__koldovstvoV2.state.garden.seeds.push('lunar_herb'); });
  await tapProp('station_garden', 0);
  await page.waitForSelector('.v2-bed', { timeout: 5000 });
  await page.click('[data-plant="0:lunar_herb"]');
  await page.waitForSelector('.v2-bed.is-growing', { timeout: 3000 });
  await shot('daily_02_garden');
  await closeModal();
  console.log('  ✓ Огород: семя посажено, грядка растёт');

  // Охота с тропы: бой за энергию
  await page.evaluate(() => { window.__koldovstvoV2.state.data.moonEnergy = 30; });
  await tapProp('station_hunt');
  await page.waitForSelector('[data-hunt="glade_1:herbs"]', { timeout: 5000 });
  await shot('daily_03_hunt');
  await page.click('[data-hunt="glade_1:herbs"]');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('CombatScene'), null, { timeout: 8000 });
  const meta = await page.evaluate(() => window.__koldovstvoV2.game.scene.getScene('CombatScene').meta);
  assert.equal(meta.mode, 'hunt');
  assert.equal(meta.huntTarget, 'herbs');
  console.log('  ✓ Охота: тропа во дворе ведёт в бой за энергию');

  // Задания в Книге
  await open('?preset=after_glade_1');
  await page.waitForTimeout(600);
  await closeDlg();
  await page.evaluate(() => window.__koldovstvoV2.ui.openBook('tasks'));
  await page.waitForSelector('.v2-task', { timeout: 5000 });
  assert.equal(await page.locator('.v2-task').count(), 7);
  assert.equal(await page.locator('.v2-request').count(), 3);
  await shot('daily_04_tasks');
  await closeModal();
  console.log('  ✓ Книга: закладка «Задания» — 7 заданий дня и 3 просьбы');

  // Шансы Колодца на экране призыва
  await page.evaluate(() => window.__koldovstvoV2.ui.openModal('altar', { tab: 'lunar' }));
  await page.waitForSelector('[data-well-odds]', { timeout: 5000 });
  const oddsText = await page.locator('[data-well-odds]').textContent();
  assert.ok(!/Амулет/.test(oddsText), 'амулетов в шансах нет');
  await closeModal();
  console.log('  ✓ Колодец: шансы на экране, без амулетов');

  // Каравай в деревне
  await open('?preset=after_glade_1&go=village', 'MapScene');
  await page.waitForTimeout(600);
  await closeDlg();
  const energy = await page.evaluate(() => window.__koldovstvoV2.state.data.moonEnergy);
  await tapProp('village_karavai', 0);
  await page.waitForFunction((e) => window.__koldovstvoV2.state.data.moonEnergy > e, energy, { timeout: 5000 });
  await shot('daily_05_karavai');
  console.log('  ✓ Деревня: каравай Тихона раз в день');
});

console.log('✓ e2e этапа 6 пройден');
