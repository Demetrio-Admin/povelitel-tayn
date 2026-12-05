#!/usr/bin/env node
/**
 * tests/e2e/v2-chapter.mjs — этап 8 в браузере: Поляна 2 открывается сюжетом, выбор судьбы духа мельницы
 * после Мельника, дело Агафьи закрывается в деревне, золотая карта края.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

await withV2Browser(async ({ page, open, shot }) => {
  const closeDlg = async () => { const b = page.locator('[data-act="dlg-close"]'); if (await b.count()) await b.click().catch(() => {}); };
  const tapProp = async (id, dy = -30) => {
    await page.evaluate((pid) => window.__koldovstvoV2.game.scene.getScenes(true)[0]?.revealProp?.(pid), id);
    await page.waitForFunction((pid) => window.__koldovstvoV2.game.scene.getScenes(true)[0]?.stage?.props?.some((x) => x.id === pid && !x.removed), id, { timeout: 6000 });
    const pt = await page.evaluate(([pid, d]) => {
      const sc = window.__koldovstvoV2.game.scene.getScenes(true)[0];
      const p = sc.stage.props.find((x) => x.id === pid && !x.removed);
      sc.stage.placeHero(p.x, p.y + 140);
      return { x: p.x, y: p.y + d };
    }, [id, dy]);
    await page.waitForTimeout(900);
    const scr = await page.evaluate(([x, y]) => {
      const cam = window.__koldovstvoV2.game.scene.getScenes(true)[0].cameras.main;
      return { x: x - cam.scrollX, y: y - cam.scrollY };
    }, [pt.x, pt.y]);
    const fb = await page.locator('#v2-frame').boundingBox();
    await page.touchscreen.tap(fb.x + fb.width * scr.x / 540, fb.y + fb.height * scr.y / 960);
  };

  // Поляна 2: сюжет ведёт в 2А, зона открыта
  await open('?preset=after_glade_1&go=glade_2', 'MapScene');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('MapScene'), null, { timeout: 8000 });
  await page.waitForTimeout(800);
  const z = await page.evaluate(() => ({ zone: window.__koldovstvoV2.game.scene.getScene('MapScene').zoneId, step: window.__koldovstvoV2.state.storyStep?.id }));
  assert.equal(z.zone, 'glade_2_a');
  assert.equal(z.step, 'g2_enter');
  await shot('chapter_01_glade2');
  await closeDlg();
  console.log('  ✓ Поляна 2 открыта сюжетом: 2А, шаг g2_enter');

  // Дело Агафьи: улики → виновник в Книге → Отвар прозрения → Агафья в деревне
  await page.evaluate(() => {
    const gs = window.__koldovstvoV2.state;
    for (const clueId of ['clue_basket_tracks', 'clue_spore_trail', 'clue_seal_mushroom']) gs.act('collect_clue', { clueId });
    gs.addItem('det_insight', 1);
  });
  await page.click('[data-act="open-book"]');
  await page.click('[data-book-tab="cases"]');
  await page.waitForSelector('[data-suspect="case_invisible_thief:sporelings"]', { timeout: 5000 });
  await page.click('[data-suspect="case_invisible_thief:sporelings"]');
  await page.waitForFunction(() => window.__koldovstvoV2.state.caseVerdict('case_invisible_thief'), null, { timeout: 4000 });
  await shot('chapter_02_verdict');
  await page.evaluate(() => window.__koldovstvoV2.ui.closeBook?.());
  await page.evaluate(() => window.__koldovstvoV2.game.scene.getScenes(true).forEach((s) => s.scene.start('MapScene', { at: 'village' })));
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('MapScene'), null, { timeout: 6000 });
  await page.waitForTimeout(600);
  await closeDlg();
  await tapProp('agafya', -20);
  await page.waitForSelector('[data-act="dlg-cta"]', { timeout: 6000 });
  await page.click('[data-act="dlg-cta"]');
  await page.waitForFunction(() => window.__koldovstvoV2.state.data.casesCompleted.includes('case_invisible_thief'), null, { timeout: 6000 });
  await shot('chapter_03_agafya');
  console.log('  ✓ Дело №2 закрыто у Агафьи Отваром прозрения');

  // Выбор судьбы духа мельницы после победы над Мельником
  await open('?preset=after_glade_3');
  await page.waitForTimeout(600);
  await closeDlg();
  await page.evaluate(() => {
    const gs = window.__koldovstvoV2.state;
    if (!gs.data.worldState.gladesUnlocked.includes('glade_4')) gs.unlockGlade('glade_4');
    gs.applyCombatOutcome({ mode: 'glade', gladeId: 'glade_4', guardId: 'guard_4' }, { victory: true });
    window.__koldovstvoV2.game.scene.getScenes(true).forEach((s) => s.scene.start('MapScene', { at: 'glade_4_c' }));
  });
  await page.waitForSelector('[data-mill-choice="exile"]', { timeout: 8000 });
  await shot('chapter_04_mill');
  await page.click('[data-mill-choice="exile"]');
  await page.waitForFunction(() => window.__koldovstvoV2.state.data.worldState.chapterChoice === 'exile', null, { timeout: 5000 });
  console.log('  ✓ Выбор судьбы духа мельницы: изгнание записано');

  // Золотая карта края
  await open('?preset=chapter_end');
  await page.waitForTimeout(600);
  await closeDlg();
  await page.evaluate(() => window.__koldovstvoV2.ui.openModal('map_tower', { tab: 'map' }));
  await page.waitForSelector('[data-map-awake]', { timeout: 5000 });
  assert.match(await page.textContent('[data-map-awake]'), /4 из 4/);
  assert.equal(await page.locator('.v2-map-pin.golden').count() >= 4, true);
  await shot('chapter_05_map');
  console.log('  ✓ Карта края: 4 из 4 полян золотые');
});
console.log('\n✓ e2e этапа 8 пройден');
