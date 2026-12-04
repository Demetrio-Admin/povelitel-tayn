#!/usr/bin/env node
/**
 * tests/e2e/v2-dreams-circle.mjs — этап 9 в браузере: утренний сон на дворе (касание пропускает),
 * строка кота с подарком и тайником, тайник дня в зоне, пересмотр сна из Книги, окно «Круг ведьм».
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

await withV2Browser(async ({ page, open, shot }) => {
  const closeDlg = async () => { const b = page.locator('[data-act="dlg-close"]'); if (await b.count()) await b.click().catch(() => {}); };

  // Сон приходит сам при входе на двор (go=dream не отмечает сон просмотренным)
  await open('?preset=after_glade_1&go=dream');
  await page.waitForSelector('[data-dream-open]', { timeout: 8000 });
  await page.waitForTimeout(3500);
  await shot('dream_01_playing');
  assert.match(await page.textContent('.v2-dream-caption'), /Девочка в инее/);
  // Досматриваем до конца: картина сворачивается в каплю, затем строка кота
  await page.waitForFunction(() => window.__koldovstvoV2.state.dreams.seen.includes('dream_01'), null, { timeout: 15000 });
  await page.waitForSelector('[data-act="dlg-cta"]', { timeout: 8000 });
  assert.match(await page.textContent('.v2-dialogue-text'), /Сонный тайник ждёт/);
  await shot('dream_02_gift');
  console.log('  ✓ Утренний сон проигрывается на дворе, кот говорит о подарке и тайнике');

  // «К тайнику» ведёт в зону, тайник забирается
  const cache = await page.evaluate(() => window.__koldovstvoV2.state.dreamCache);
  await page.click('[data-act="dlg-cta"]');
  await page.waitForFunction((z) => window.__koldovstvoV2.game.scene.isActive('ZoneScene') && window.__koldovstvoV2.game.scene.getScene('ZoneScene').zoneId === z, cache.zoneId, { timeout: 8000 });
  await page.waitForTimeout(800);
  await closeDlg();
  const has = await page.evaluate(() => window.__koldovstvoV2.game.scene.getScene('ZoneScene').stage.props.some((p) => p.id === 'dream_cache' && !p.removed));
  assert.equal(has, true, 'тайник стоит в зоне');
  await page.evaluate(() => {
    const sc = window.__koldovstvoV2.game.scene.getScene('ZoneScene');
    const p = sc.stage.props.find((x) => x.id === 'dream_cache');
    sc.stage.hero.x = p.x; sc.stage.hero.y = p.y + 120;
  });
  await page.waitForTimeout(900);
  await shot('dream_03_cache');
  await page.evaluate(() => {
    const sc = window.__koldovstvoV2.game.scene.getScene('ZoneScene');
    sc.stage.props.find((x) => x.id === 'dream_cache').onInteract(sc.stage.props.find((x) => x.id === 'dream_cache'));
  });
  assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.dreamCache), null);
  console.log('  ✓ Тайник дня в зоне, которую показал сон, забирается');

  // Пересмотр сна из Книги; касание пропускает
  await page.evaluate(() => window.__koldovstvoV2.ui.openBook('dreams'));
  await page.waitForSelector('[data-dream-replay="dream_01"]', { timeout: 5000 });
  await shot('dream_04_book');
  await page.click('[data-dream-replay="dream_01"]');
  await page.waitForSelector('[data-dream-open]', { timeout: 5000 });
  await page.waitForTimeout(600);
  await page.locator('[data-dream-open]').dispatchEvent('pointerdown');
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('ZoneScene') && !document.querySelector('[data-dream-open]'), null, { timeout: 6000 });
  assert.equal(await page.evaluate(() => window.__koldovstvoV2.state.dreams.seen.length), 1, 'пересмотр не тратит сон');
  console.log('  ✓ Сон пересматривается из Книги, касание пропускает');

  // Круг ведьм после главы: один рейтинг, лавка знаков, письма, бой
  await open('?preset=chapter_end&go=hub');
  await page.waitForTimeout(600);
  await closeDlg();
  await page.evaluate(() => window.__koldovstvoV2.ui.openModal('arena'));
  await page.waitForSelector('[data-circle]', { timeout: 5000 });
  assert.match(await page.textContent('.v2-modal'), /Круг ведьм/);
  assert.equal(await page.locator('[data-race-kind]').count(), 0, 'рейтинг один');
  await shot('circle_01_modal');
  await page.click('[data-act="claim-arena-payout"]');
  assert.ok(await page.evaluate(() => window.__koldovstvoV2.state.itemQty('circle_sign')) >= 5);
  await page.locator('[data-arena-fight]').first().click();
  await page.waitForFunction(() => window.__koldovstvoV2.game.scene.isActive('CombatScene'), null, { timeout: 8000 });
  assert.equal(await page.evaluate(() => window.__koldovstvoV2.game.scene.getScene('CombatScene').meta.mode), 'arena');
  console.log('  ✓ Круг ведьм: выплата знаками, соперник вызывается на бой');
});
console.log('\n✓ e2e этапа 9 пройден');
