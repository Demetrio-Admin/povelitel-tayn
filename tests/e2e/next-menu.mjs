/** Цель на HUD, короткий путь к улучшению, страницы и тапы на двух размерах телефона.
 * npm run build && NEXT_CANVAS=1 node tests/e2e/next-menu.mjs */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu', 'ExplorationScene', 60000);
  await skipPrologue(page);
  await page.evaluate(() => {
    const w = window.__witch;
    w.state.markEvent('prologue_seen');
    w.settings.set('hints', false);
    w.tutorial.hide();
    const u = window.__game.scene.getScene('UIScene');
    if (u.dlg) u.closeDialogue(true);
    u.goalBanner?.destroy();
    u.goalBanner = null;
    u.toasts.slice().forEach(t => u.dropToast(t));
    // Здесь проверяем контракт UI со сценарием; живые маршруты проверяет отдельный тест главы.
    window.__goal = { title: 'Осмотри печь Тихона', why: 'В золе отпечаток крыла.', action: 'Путь', stepId: 'v1_village', recipe: 'det_insight' };
    window.__actions = [];
    const ctx = window.__nextUi.worldCtx;
    ctx.objective = () => window.__goal;
    ctx.followObjective = action => { window.__actions.push(action); return { ok: true }; };
  });
  // Настоящие касания с проверкой hit target и неподвижности кнопки.
  // В SwiftShader обработка нескольких кадров занимает дольше обычных 10 с.
  const tap = selector => page.locator(selector).first().tap({ timeout: 30000 });
  const check = async (name, width) => {
    const bad = await page.evaluate(() => {
      const sel = '.v2-book,.v2-book-page,.v2-book-tabs,.v2-modal,.v2-modal-body,.nx-well,.nx-more-pages,.nx-objective';
      return [...document.querySelectorAll(sel)].filter(el => el.clientWidth && (el.scrollWidth > el.clientWidth + 1
        || el.getBoundingClientRect().right > window.innerWidth + 1 || el.getBoundingClientRect().left < -1)).map(el => el.className);
    });
    assert.deepEqual(bad, [], name + ': окно не должно выходить за экран');
    await shot('menu-' + width + '-' + name);
  };
  for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
    const { width } = viewport;
    await page.setViewportSize(viewport);
    // До следующего тика HUD ещё может быть видна предыдущая цель или
    // раскладка другого размера. Ждём и модель, и реальную кнопку её действия.
    await page.waitForFunction(({ width, height }) => {
      const ui = window.__nextUi, panel = ui.objectivePanel;
      const frame = document.getElementById('v2-frame').getBoundingClientRect();
      const canvas = window.__game.canvas.getBoundingClientRect();
      return innerWidth === width && innerHeight === height
        && Math.abs(frame.width - canvas.width) < 1 && Math.abs(frame.height - canvas.height) < 1
        && ui.displayedObjective === window.__goal && panel?.isConnected && !panel.hidden
        && panel.querySelector('.nx-objective-act')?.textContent === window.__goal.action;
    }, viewport, { timeout: 30000 });
    await check('hud', width);
    await tap('.nx-objective-act');
    assert.deepEqual(await page.evaluate(() => window.__actions.splice(0)), ['Путь']);
    // За время тапа герой мог подойти к жителю: один старый тап не должен отдать предмет.
    assert.deepEqual(await page.evaluate(() => {
      const btn = document.querySelector('.nx-objective-act');
      btn.dispatchEvent(new PointerEvent('pointerdown'));
      window.__goal.action = 'Отдать';
      btn.click();
      window.__goal.action = 'Путь';
      btn.dispatchEvent(new PointerEvent('pointerdown'));
      window.__goal.id = 'other-object';
      btn.click();
      delete window.__goal.id;
      return window.__actions;
    }), []);
    await tap('.nx-objective-text');
    await check('journal', width);
    assert.ok(await page.locator('.v2-book-tabs button, .v2-close-btn').evaluateAll(els =>
      els.length >= 5 && els.every(el => el.clientHeight + 2 >= 44 && el.clientWidth + 2 >= 44)), 'кнопки навигации не меньше 44px');
    await tap('[data-open-powers]');
    await check('powers', width);
    assert.ok(await page.locator('[data-power-up="fire"]').isVisible());
    await tap('[data-fold="coming"] summary');
    const before = await page.locator('.v2-book-page').evaluate(el => { el.scrollTop = 90; return el.scrollTop; });
    await page.evaluate(() => window.__nextUi.render());
    assert.ok(before > 0 && await page.locator('[data-fold="coming"]').evaluate(el => el.open));
    assert.equal(await page.locator('.v2-book-page').evaluate(el => el.scrollTop), before, 'обновление страницы не сбрасывает чтение');
    await tap('[data-book-tab="familiars"]');
    await tap('[data-fam-card]');
    await check('familiar', width);
    await tap('[data-fam-back]');
    await tap('[data-more-pages]');
    await check('more', width);
    await tap('[data-book-tab="story"]');
    assert.ok(await page.locator('[data-book-page="story"]').isVisible());
    await tap('[data-book-tab="settings"]');
    await check('settings', width);
    await tap('[data-act="close-modal"]');
    for (const name of ['bag', 'well', 'cauldron']) {
      await page.evaluate(n => {
        const d = window.__nextUi;
        if (n === 'well') d.openWell();
        else if (n === 'bag') d.openBag();
        else d.openModal('cauldron', { tab: 'potions' });
      }, name);
      await check(name, width);
      if (name === 'cauldron') assert.equal(await page.locator('[data-brew-potion]').first().getAttribute('data-brew-potion'), 'det_insight');
      await page.evaluate(() => window.__nextUi.closeModal());
    }
    console.log('  ✓ ' + width + ': цель, защита от случайного действия, улучшение, отряд, записи, настройки, сумка, колодец и котёл');
  }
});
