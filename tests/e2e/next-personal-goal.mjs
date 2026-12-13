/** Силы и котёл → закладка → путь и возврат к сюжету. Состояние мира подготовлено, нажатия настоящие. */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

for (const width of [360, 390]) {
  await withNextBrowser(async ({ page, open, shot }) => {
    await open('?reset&skipmenu', 'ExplorationScene', 60000);
    await skipPrologue(page);
    const story = await page.evaluate(() => {
      const w = window.__witch, g = w.game;
      g.act('collect_clue', { clueId: 'clue_frost_in_oven' });
      w.state.markEvent('fire_gate_open');
      g.data.heroLevel = 3;
      g.data.coins = 400;
      for (const id of ['rune_dust', 'lunar_herb', 'glow_mushroom']) g.addItem(id, -g.itemQty(id));
      g._emit();
      window.__nextUi.openBook('powers');
      return w.quests.currentStep().id;
    });
    const check = async selector => {
      await page.locator(selector).first().waitFor({ timeout: 10000 });
      const excess = await page.locator(selector).evaluateAll(els => els.some(e =>
        e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1));
      assert.ok(!excess, selector + ' должен уместиться на экране');
    };
    const pin = page.locator('[data-pin-id="fire"]');
    await check('[data-pin-id="fire"]');
    await shot('power-goal-' + width);
    await pin.tap();
    await page.waitForFunction(() => window.__game.scene.getScene('ExplorationScene').path?.target);
    const goal = () => page.evaluate(() => window.__nextUi.worldCtx.objective());
    assert.equal((await goal()).item, 'rune_dust');
    await page.waitForTimeout(500);
    await shot('power-trail-' + width);
    await page.evaluate(() => window.__nextUi.openBook('journal'));
    await check('[data-personal]');
    await shot('pin-journal-' + width);
    await page.locator('[data-unpin]').tap();
    assert.equal((await goal()).stepId, story);
    assert.ok(!(await goal()).personal);
    await page.evaluate(() => window.__nextUi.openModal('cauldron'));
    const fold = page.locator('[data-fold="recipes"]:not([open]) > summary');
    if (await fold.count()) await fold.tap();
    await check('[data-pin-id="pot_smoke"]');
    await shot('recipe-choice-' + width);
    await page.locator('[data-pin-id="pot_smoke"]').tap();
    assert.equal((await goal()).item, 'lunar_herb');
    await page.evaluate(() => window.__witch.game.addItem('lunar_herb', 3));
    assert.equal((await goal()).item, 'glow_mushroom');
    await page.evaluate(() => window.__witch.game.addItem('glow_mushroom', 2));
    assert.equal((await goal()).target, 'house_cauldron');
    await page.evaluate(() => window.__nextUi.openModal('cauldron'));
    await shot('recipe-ready-' + width);
    await page.locator('[data-brew-potion="pot_smoke"]').tap();
    assert.ok(!(await goal()).personal);
    assert.equal((await goal()).stepId, story);
    console.log('  ✓ ' + width + ': Силы, Котёл, смена ресурса, тропа, журнал, снятие цели, варка и возврат.');
  }, { viewport: { width, height: width === 360 ? 640 : 844 } });
}
