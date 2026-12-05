#!/usr/bin/env node
/**
 * tests/e2e/v2-controls.mjs — управление как в основной игре (src/v2/world/controls.js):
 * джойстик под пальцем, клавиши WASD/стрелки, препятствия не пускают, круглая кнопка действия рядом
 * с предметом и E, Esc — меню.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

await withV2Browser(async ({ page, open, errors, shot }) => {
  await open('?preset=after_glade_1&go=hub', 'MapScene');
  await page.waitForTimeout(800);
  const hero = () => page.evaluate(() => { const h = window.__koldovstvoV2.ui.stage.hero; return { x: h.x, y: h.y }; });
  const place = (x, y) => page.evaluate(([px, py]) => window.__koldovstvoV2.ui.stage.placeHero(px, py), [x, y]);

  // Свободное место у героя, чтобы шагам ничего не мешало
  const start = await page.evaluate(() => {
    const st = window.__koldovstvoV2.ui.stage;
    const h = st.hero;
    for (let r = 0; r < 600; r += 14) {
      for (const [dx, dy] of [[0, r], [r, 0], [-r, 0], [0, -r]]) {
        const x = h.x + dx; const y = h.y + dy;
        if ([-120, -60, 0, 60, 120].every((o) => st._free(x + o, y) && st._free(x, y + o))) return { x, y };
      }
    }
    return { x: h.x, y: h.y };
  });
  await place(start.x, start.y);
  await page.waitForTimeout(300);

  // 1. Джойстик: палец ведёт вправо — герой идёт вправо, кольцо видно; палец отпущен — стоит
  const fb = await page.locator('#v2-frame').boundingBox();
  const a = await hero();
  await page.mouse.move(fb.x + fb.width * 0.4, fb.y + fb.height * 0.55);
  await page.mouse.down();
  await page.mouse.move(fb.x + fb.width * 0.4 + 60, fb.y + fb.height * 0.55, { steps: 6 });
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#v2-joy.on').count(), 1, 'под пальцем джойстик');
  await shot('controls_joystick');
  await page.mouse.up();
  const b = await hero();
  assert.ok(b.x - a.x > 40 && Math.abs(b.y - a.y) < 20, `джойстик вправо ведёт вправо (${Math.round(a.x)} → ${Math.round(b.x)})`);
  assert.equal(await page.locator('#v2-joy.on').count(), 0, 'палец отпущен — джойстик спрятан');
  await page.waitForTimeout(250);
  const c = await hero();
  assert.ok(Math.hypot(c.x - b.x, c.y - b.y) < 2, 'палец отпущен — герой стоит');
  console.log('  ✓ Джойстик под пальцем: герой идёт, пока палец ведёт');

  // 2. Клавиши: стрелка влево и A
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowLeft');
  const d = await hero();
  assert.ok(c.x - d.x > 40, `стрелка влево (${Math.round(c.x)} → ${Math.round(d.x)})`);
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyS');
  const e = await hero();
  assert.ok(e.y - d.y > 30, 'S — вниз');
  console.log('  ✓ Клавиши: стрелки и WASD');

  // 3. Препятствие: упираемся в дом — герой не заходит в закрытые клетки и скользит вдоль
  const wall = await page.evaluate(() => {
    const st = window.__koldovstvoV2.ui.stage;
    const p = st.props.filter((x) => !x.removed && x.obstacle && x.obstacle.w > 140)
      .sort((m, n) => Math.hypot(m.x - st.hero.x, m.y - st.hero.y) - Math.hypot(n.x - st.hero.x, n.y - st.hero.y))
      .find((x) => st._free(x.obstacle.x + x.obstacle.w / 2, x.obstacle.y + x.obstacle.h + 40));
    return p && { id: p.id || p.texture, o: p.obstacle };
  });
  assert.ok(wall, 'рядом есть дом или большой камень');
  await place(wall.o.x + wall.o.w / 2, wall.o.y + wall.o.h + 40);
  await page.waitForTimeout(200);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1200);
  await page.keyboard.up('KeyW');
  const f = await page.evaluate(() => { const st = window.__koldovstvoV2.ui.stage; return { y: st.hero.y, free: st._free(st.hero.x, st.hero.y) }; });
  assert.ok(f.free, 'герой стоит на свободной клетке');
  assert.ok(f.y > wall.o.y + wall.o.h - 4, `сквозь ${wall.id} не пройти (${Math.round(f.y)} при основании ${Math.round(wall.o.y + wall.o.h)})`);
  console.log(`  ✓ Препятствие (${wall.id}) не пускает`);

  // 4. Кнопка действия у Котла и E
  const cauldron = await page.evaluate(() => {
    const st = window.__koldovstvoV2.ui.stage;
    const p = st.props.find((x) => x.id === 'station_cauldron' && !x.removed);
    const { ax, ay } = st._approachOf(p);
    return { ax, ay };
  });
  await place(cauldron.ax, cauldron.ay);
  await page.waitForSelector('.v2-ctx-btn', { timeout: 3000 });
  assert.match(await page.textContent('.v2-ctx-btn'), /Котёл/);
  await shot('controls_action');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__koldovstvoV2.ui.modal?.name === 'cauldron', null, { timeout: 3000 });
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.__koldovstvoV2.ui.modal), null, 'Esc закрывает окно');
  await page.click('[data-act="world-action"]');
  await page.waitForFunction(() => window.__koldovstvoV2.ui.modal?.name === 'cauldron', null, { timeout: 3000 });
  await page.keyboard.press('Escape');
  console.log('  ✓ Рядом с Котлом — круглая кнопка «Котёл»; E и касание открывают его');

  // 5. Вдали от всего кнопки нет
  await place(start.x, start.y);
  await page.waitForTimeout(300);
  const far = await page.evaluate(() => window.__koldovstvoV2.ui.stage._nearestInteractable());
  if (!far) assert.equal(await page.locator('.v2-ctx-btn').count(), 0, 'вдали от предметов кнопки действия нет');
  assert.deepEqual(errors, []);
});
console.log('\n✓ Управление как в основной игре работает.');
