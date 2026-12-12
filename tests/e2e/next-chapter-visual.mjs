#!/usr/bin/env node
/** npm run build && node tests/e2e/next-chapter-visual.mjs
 * Реальный HUD, Phaser + DOM на 9:16 и 19.5:9. NEXT_SHOT_DIR сохраняет контрольные кадры.
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu', 'ExplorationScene', 60000);
  await skipPrologue(page);
  await page.evaluate(() => {
    const w = window.__witch, u = window.__game.scene.getScene('UIScene');
    w.state.markEvent('prologue_seen');
    w.settings.set('hints', false);
    w.tutorial.hide();
    if (u.dlg) u.closeDialogue(true);
    const s = window.__game.scene.getScene('ExplorationScene');
    s.combatBlockedUntil = 1e12;
    s.player.setPosition(895, 5130);
    s.cameras.main.centerOn(s.player.x, s.player.y - s.followOffsetY);
  });
  await page.waitForFunction(() => {
    const s = window.__game.scene.getScene('ExplorationScene');
    return !s.lazyObjects.length && !s.lazyEnemies.length && !s.lazyProps.length;
  }, null, { timeout: 60000 });
  await page.waitForTimeout(600);
  const sceneArt = await page.evaluate(() => {
    const s = window.__game.scene.getScene('ExplorationScene');
    const keys = s.children.list.map(c => c.texture?.key);
    return {
      moss: s.baseGroundKey(), trees: keys.some(k => k?.startsWith('prop_tree_autumn')),
      house: keys.includes('yasna-firelight') && s.textures.exists('city_final_home_wall'), night: keys.filter(k => /^ch1-glade_\d-sleep$/.test(k)).length,
    };
  });
  assert.deepEqual(sceneArt, { moss: 'ch1-moss', trees: true, house: true, night: 12 });
  for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
    const W = viewport.width;
    await page.setViewportSize(viewport);
    await page.waitForTimeout(450);
    await shot('next-house-' + W);
    const notice = await page.evaluate(() => {
      const u = window.__game.scene.getScene('UIScene'), dom = window.__nextUi;
      const s = window.__game.scene.getScene('ExplorationScene');
      u.toasts.slice().forEach(t => u.dropToast(t));
      u.showGoalBanner('Смотри, на дорожке следы! Попробуй рассмотреть их Взглядом.', 'Варфоломей');
      s.heroSay('Здесь пахнет мятой.');
      u.toast('+10 опыта');
      u.toast('+2 Лунная трава');
      dom.showCompanionCard({ icon: 'fam_badger_trapped', line: 'Теперь он с тобой', name: 'Моховой барсук', role: 'Защищает отряд' }, 30000);
      u.layoutNotices(0);
      return [u.goalBanner.visible, u.toasts.some(t => t.visible), s.speech.c.visible, !!dom.companionCard];
    });
    assert.deepEqual(notice, [true, false, false, false], 'сначала только кот');
    await page.waitForFunction(() => window.__game.scene.getScene('UIScene').goalBanner?.alpha === 1,
      null, { timeout: 30000 });
    await shot('next-goal-' + W);
    // Нажимаем крестик настоящим касанием в верхней камере.
    await page.touchscreen.tap(Math.round(562 * W / 720), Math.round(208 * W / 720));
    const card = page.locator('.v2-companion-card');
    await card.waitFor({ timeout: 20000 });
    await page.waitForTimeout(500);
    const rect = await card.boundingBox();
    assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= W * .84 && rect.y >= W * .22
      && rect.y + rect.height < viewport.height * .43, 'спутник не закрывает ману, Карту или героя ' + JSON.stringify(rect));
    await shot('next-card-' + W);
    const sequence = await page.evaluate(() => {
      const u = window.__game.scene.getScene('UIScene'), dom = window.__nextUi;
      const live = () => !!document.querySelector('.v2-companion-card');
      const visible = () => u.toasts.filter(t => t.visible).length;
      const stats = [live(), visible()];
      u.openBook();
      u.layoutNotices(40000);
      stats.push(!!dom.modal, live(), visible());
      dom.closeModal();
      u.layoutNotices(0);
      stats.push(live(), visible());
      u.layoutNotices(40000);
      u.layoutNotices(0);
      stats.push(live(), visible());
      u.dropToast(u.toasts[0]);
      u.layoutNotices(0);
      stats.push(visible());
      return stats;
    });
    assert.deepEqual(sequence, [true, 0, true, false, 0, true, 0, false, 1, 1], 'в Книге очередь ждёт, затем по одной награде');
    console.log('  ✓ ' + W + ': одна реплика за раз, настоящая кнопка закрытия, пауза за Книгой');
  }

  const dock = await page.evaluate(() => {
    const g = window.__witch.game, u = window.__game.scene.getScene('UIScene');
    for (const id of ['telekinesis', 'ice', 'whirlwind', 'astral']) g.unlockPower(id);
    g.data.heroLevel = 12;
    g._emit();
    u.refreshDock();
    u.onFocus({ label: 'Сдвинуть · 15 маны', icon: 'icon_hand', color: 0xffe6aa });
    const buttons = [...u.dock.map(s => s.btn), u.buttons.bag];
    return {
      right: u.ctx.x + u.ctxLabel.x + u.ctxLabel.width / 2,
      areas: buttons.map(b => ({ x: b.x, w: b.bg.input.hitArea.width, label: b.text.displayWidth })),
    };
  });
  assert.ok(dock.right < 710, 'подпись с ценой не срезана');
  assert.equal(dock.areas.length, 6);
  let edge = 0;
  for (const { x, w, label } of dock.areas) {
    assert.ok(w >= 88 && x - w / 2 >= edge && label <= w + 2, 'силы и сумка: непересекающиеся зоны от 44 px ' + JSON.stringify(dock.areas));
    edge = x + w / 2;
  }
  assert.ok(edge <= 720);
  await shot('next-dock-390');
  const before = await page.evaluate(() => {
    const s = window.__game.scene.getScene('ExplorationScene');
    s.thawCanopy('glade_2', { x: 1830, baseY: 3560 });
    return { solids: s.solids.getLength(), start: s.tweens.time };
  });
  // Phaser считает кадр длиннее 500 мс за 33 мс анимации. Даём на переход
  // (задержка до 2,6 с + 0,95 с таяния) 6 с часов TweenManager, не реальных.
  // Внешний предел нужен только на случай остановки самих часов.
  await page.waitForFunction(start => {
    const s = window.__game.scene.getScene('ExplorationScene');
    if (s.tweens.time - start > 6 && s.children.list.some(c => c.texture?.key === 'ch1-glade_2-sleep')) {
      throw new Error('Вторая поляна не оттаяла за 6 секунд анимации');
    }
    return !s.children.list.some(c => c.texture?.key === 'ch1-glade_2-sleep');
  }, before.start, { timeout: 120000 });
  const result = await page.evaluate(() => {
    const s = window.__game.scene.getScene('ExplorationScene');
    return [s.solids.getLength(), s.children.list.filter(c => /^ch1-glade_\d-sleep$/.test(c.texture?.key)).length];
  });
  assert.deepEqual(result, [before.solids, 9], 'свет изменился только на трёх участках одной поляны, коллизии на месте');
  console.log('  ✓ Пять сил с сумкой, все 12 участков и пробуждение одной поляны');
}, { viewport: { width: 360, height: 640 } });
