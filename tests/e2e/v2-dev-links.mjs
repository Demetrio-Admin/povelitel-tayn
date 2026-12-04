#!/usr/bin/env node
/**
 * tests/e2e/v2-dev-links.mjs — ссылки проверки v2 открывают нужную сцену с нужным прогрессом.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

const CASES = [
  ['?preset=fresh&go=hub', 'HubScene'],
  ['?preset=after_prologue&go=glade_1', 'ZoneScene'],
  ['?preset=after_prologue&go=zone:glade_1_c', 'ZoneScene'],
  ['?preset=after_glade_3&go=glade_3', 'GladeScene'],
  ['?preset=chapter_end&go=combat:tower:5', 'CombatScene'],
  ['?preset=after_prologue&go=combat:glade_1:guard_1', 'CombatScene'],
];

await withV2Browser(async ({ page, open, shot }) => {
  for (const [q, scene] of CASES) {
    await open(q, scene);
    await page.waitForTimeout(400);
    await shot(`devlink_${q.replace(/[^a-z0-9]+/gi, '_')}`);
    console.log(`  ✓ ${q} → ${scene}`);
  }
  const mastered = await page.evaluate(() => window.__koldovstvoV2.state.data.worldState.masteredGlades.length);
  assert.equal(mastered, 0, 'последний пресет after_prologue: поляны ещё не пробуждены');
});
console.log('\n✓ Ссылки проверки v2 открывают свои сцены.');
