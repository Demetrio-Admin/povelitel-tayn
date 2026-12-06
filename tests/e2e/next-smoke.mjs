#!/usr/bin/env node
/**
 * tests/e2e/next-smoke.mjs — новая версия открывается по своему адресу и играет в браузере, не трогая основную игру.
 *   npm run build && node tests/e2e/next-smoke.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue } from './next-harness.mjs';

await withNextBrowser(async ({ page, open, shot }) => {
  await open('?reset&skipmenu');
  await skipPrologue(page);   // этап 8: пролог проверяет next-prologue.mjs
  console.log('  ✓ next.html → мир (ExplorationScene)');
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__witch.state.save());
  const keys = await page.evaluate(() => Object.keys(localStorage));
  assert.ok(keys.includes('koldovstvo_next_save_v1'), `сохранение под своим ключом: ${keys.join(', ')}`);
  assert.ok(!keys.some((k) => k.startsWith('witch_rpg_')), 'ключи основной игры не появились');
  console.log('  ✓ сохранение под ключом koldovstvo_next_save_v1, ключей основной игры нет');
  const online = await page.evaluate(() => !!window.__witch?.session);
  assert.equal(online, false, 'без своей тестовой базы новая версия играет без сервера');
  console.log('  ✓ без сервера (режим браузера)');
  await shot('next-smoke');
});
console.log('\n✓ Новая версия запускается');
