#!/usr/bin/env node
/**
 * tests/e2e/v2-story.mjs — этап 5: сюжет Поляны 1 в браузере. Кокон в 1А (Отвар тепла → Спорик),
 * печать на камне Взглядом, ритуал у Сердца поляны после стража, выбор виновника в Книге, печь в деревне.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

await withV2Browser(async ({ page, open, shot }) => {
  const frame = async () => page.locator('#v2-frame').boundingBox();
  const tapProp = async (id, dy = -30) => {
    await page.evaluate((pid) => window.__koldovstvoV2.game.scene.getScenes(true)[0]?.revealProp?.(pid), id);
    await page.waitForFunction((pid) => window.__koldovstvoV2.game.scene.getScenes(true)[0]?.stage?.props?.some((x) => x.id === pid && !x.removed), id, { timeout: 6000 });
    const pt = await page.evaluate(([pid, d]) => {
      const sc = window.__koldovstvoV2.game.scene.getScenes(true)[0];
      const p = sc.stage.props.find((x) => x.id === pid && !x.removed);
      // Камера следит за героем: подводим героя ближе и ждём, пока предмет попадёт в кадр
      sc.stage.placeHero(p.x, p.y + 140);
      return { x: p.x, y: p.y + d };
    }, [id, dy]);
    await page.waitForTimeout(900);
    const scr = await page.evaluate(([x, y]) => {
      const cam = window.__koldovstvoV2.game.scene.getScenes(true)[0].cameras.main;
      return { x: x - cam.scrollX, y: y - cam.scrollY };
    }, [pt.x, pt.y]);
    const fb = await frame();
    await page.touchscreen.tap(fb.x + fb.width * scr.x / 540, fb.y + fb.height * scr.y / 960);
  };
  const closeDlg = async () => { const b = page.locator('[data-act="dlg-close"]'); if (await b.count()) await b.click().catch(() => {}); };

  // Кокон: Отвар тепла из первой варки освобождает Спорика
  await open('?preset=in_village&go=zone:glade_1_a', 'MapScene');
  await page.waitForTimeout(600);
  await closeDlg();
  await tapProp('g1a_cocoon');
  await page.waitForSelector('[data-act="dlg-cta"]', { timeout: 8000 });
  await page.click('[data-act="dlg-cta"]');
  await page.waitForSelector('[data-act="reveal-take"]', { timeout: 5000 });
  await shot('story_01_sporik');
  await page.click('[data-act="reveal-take"]');
  await page.waitForFunction(() => document.querySelector('.v2-dialogue-text')?.textContent.includes('Тепло!'), null, { timeout: 5000 });
  assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.data.units.fam_hedgehog.unlocked), true);
  console.log('  ✓ Кокон: Отвар тепла → Спорик и его реплика');

  // Ритуал у Сердца поляны после стража
  await open('?preset=in_village&go=zone:glade_1_b', 'MapScene');
  await page.evaluate(() => {
    const gs = window.__koldovstvoV2.state;
    gs.act('free_cocoon', { zoneId: 'glade_1_a', familiarId: 'fam_hedgehog' });
    gs.applyCombatOutcome({ mode: 'glade', gladeId: 'glade_1', guardId: 'guard_1' }, { victory: true, actionsLog: [], stats: {} });
    window.__koldovstvoV2.game.scene.getScene('MapScene').scene.restart({ at: 'glade_1_b' });
  });
  await page.waitForTimeout(800);
  await closeDlg();
  await tapProp('g1b_heart', -60);
  await page.waitForSelector('[data-act="dlg-cta"]', { timeout: 8000 });
  await page.click('[data-act="dlg-cta"]');
  await page.waitForFunction(() => window.__koldovstvoV2.state.data.worldState.awakenedGlades.includes('glade_1'), null, { timeout: 5000 });
  await page.waitForTimeout(1400);
  await shot('story_02_ritual');
  assert.doesNotMatch(await page.textContent('.v2-loc-pill'), /спит/);
  console.log('  ✓ Ритуал у Сердца поляны: зоны проснулись');

  // Виновник в Книге и печь в деревне
  await page.evaluate(() => {
    const gs = window.__koldovstvoV2.state;
    gs.act('collect_clue', { clueId: 'clue_seal_stone' });
    gs.act('collect_clue', { clueId: 'clue_thorns_soot' });
  });
  await page.click('[data-act="open-book"]');
  await page.click('[data-book-tab="cases"]');
  await page.click('[data-suspect="case_hearth_ember:mitya"]');
  assert.match(await page.textContent('[data-case-story]'), /Мальчишки печей не морозят/);
  await page.click('[data-suspect="case_hearth_ember:shadow"]');
  await shot('story_03_verdict');
  await page.click('[data-hearth-travel="village"]');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('MapScene'), null, { timeout: 6000 });
  await page.waitForTimeout(500);
  await closeDlg();
  await tapProp('baker_oven', -20);
  await page.waitForFunction(() => window.__koldovstvoV2.state.data.casesCompleted.includes('case_hearth_ember'), null, { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot('story_04_oven');
  assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.storyStep?.id), 'g2_enter', 'сюжет Поляны 1 пройден, ведёт на Поляну 2');
  console.log('  ✓ Виновник — тень в лесу; уголёк Терновницы разжёг печь Тихона');
});
console.log('\n✓ Сюжет Поляны 1 в браузере пройден.');
