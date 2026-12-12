import assert from 'node:assert/strict';
import { withNextBrowser } from './next-harness.mjs';

// The full interaction suite runs in Canvas in software-only CI. Do not lose
// coverage of the production renderer: force the real WebGL context here.
process.env.NEXT_CANVAS = '0';
const T = 150_000;
await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu', 'ExplorationScene', T);
  assert.equal(await page.evaluate(() => window.__game.renderer.type), 2, 'Phaser uses WebGL, not Canvas');
  console.log('  ✓ WebGL: production renderer initialized');
  const night = page.locator('.v2-story-open:not(.is-out)');
  if (await night.count()) await night.first().click({ force: true, timeout: T });
  await page.waitForFunction(() => window.__witch.mode === 'exploration' && !window.__witch.modalOpen && !document.querySelector('.v2-story-open'), null, { timeout: T });
  assert.equal(await page.evaluate(() => window.__witch.game.storyStep?.id), 'p3_badger');
  const pos = await page.evaluate(() => {
    const s = window.__game.scene.getScene('ExplorationScene'), cam = s.cameras.main;
    const o = s.objects.find(o => o.id === 'porch_badger');
    const r = window.__game.canvas.getBoundingClientRect();
    return { x: r.x + (o.x - cam.worldView.x) / cam.worldView.width * r.width,
      y: r.y + (o.y - o.sprite.displayHeight * .5 - cam.worldView.y) / cam.worldView.height * r.height,
      start: { x: s.player.x, y: s.player.y } };
  });
  assert.ok(pos.x >= 0 && pos.x < 390 && pos.y >= 0 && pos.y < 844);
  await page.touchscreen.tap(pos.x, pos.y);
  await page.waitForFunction(() => window.__game.scene.getScene('ExplorationScene').interaction.focus?.id === 'porch_badger', null, { timeout: T });
  const arrived = await page.evaluate(() => { const s = window.__game.scene.getScene('ExplorationScene'); return { x: s.player.x, y: s.player.y }; });
  assert.ok(Math.hypot(arrived.x-pos.start.x,arrived.y-pos.start.y) > 40, 'the avatar really walked, without teleport');
  await shot('next-webgl-porch');
  console.log('  ✓ WebGL: actual touch and navigation to Badger');
  const act = page.locator('.nx-objective-act', { hasText: 'Огонь' });
  await act.waitFor({ timeout: T });
  await act.tap({ timeout: T });
  await page.waitForFunction(() => window.__witch.game.data.onboardingStep >= 1, null, { timeout: T });
  assert.deepEqual(await page.evaluate(() => window.__witch.game.data.squadSlots), ['fam_badger']);
  console.log('  ✓ WebGL: Badger freed by actual touch');
  await page.waitForFunction(() => window.__game.scene.isActive('CombatScene') && window.__game.scene.getScene('CombatScene').engine, null, { timeout: T });
  assert.equal(await page.evaluate(() => window.__game.scene.getScene('CombatScene').meta.mode), 'tutorial');
  console.log('  ✓ WebGL: tutorial battle entered');
  const fire = page.locator('[data-spell="spell_fire"].coach');
  await fire.waitFor({ timeout: T });
  await fire.tap({ timeout: T });
  await page.waitForFunction(() => {
    const s = window.__game.scene.getScene('CombatScene');
    return s?.engine && s.engine.time > 0 && !document.querySelector('[data-spell="spell_fire"].coach');
  }, null, { timeout: T });
  await shot('next-webgl-combat');
  console.log('  ✓ WebGL: загрузка, реальный тап и ходьба к Барсуку, Огонь, первый бой и ручная магия');
}, { viewport: { width: 390, height: 844 } });
