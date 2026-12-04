#!/usr/bin/env node
/**
 * tests/v2-glade-layouts-test.mjs — раскладка Полян 1–4 v2 (Node).
 *
 *   - постоянные ID узлов, стражей, преград и улик и награды узлов не изменились (на них ссылаются сохранения);
 *   - мир 960×1440 совпадает с пропорцией картины 1024×1536;
 *   - каждая точка интерактива внутри области ходьбы, не в воде и не в нарисованных стенах;
 *   - до каждой точки можно дойти от старта героя — и на живописном фоне, и в запасном тайловом виде;
 *   - точки не налезают друг на друга;
 *   - пакет 3 описывает картину каждой поляны и спрайт каждого узла; схемы в art/schemes на месте.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPath } from '../src/v2/world/pathfinding.js';
import { fallbackTerrain, gladeBgKey, isPaintedGlade, waterBlocks } from '../src/v2/world/gladeLayout.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const layouts = read('config/glade-layouts.json');
const manifest = read('config/assets.manifest.json');
const specs = read('tools/art/v2-pack-specs.json');
const { world } = layouts;

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const PINNED = {
  glade_1: { guard: 'guard_1', barrier: 'hot_spring_1', seal: 'seal_glade_1', nodes: { herb_1: { lunar_herb: 3, coins: 35 }, herb_2: { lunar_herb: 3, coins: 35 }, dust_1: { rune_dust: 4, coins: 50 } } },
  glade_2: { guard: 'guard_2', barrier: 'bramble_2', seal: 'seal_glade_2', nodes: { mush_1: { glow_mushroom: 4, coins: 55 }, mush_2: { glow_mushroom: 4, coins: 55 }, resin_1: { amber_resin: 4, coins: 65 } } },
  glade_3: { guard: 'guard_3', barrier: null, seal: 'seal_glade_3', nodes: { dew_1: { silver_dew: 4, coins: 85 }, dew_2: { silver_dew: 4, coins: 85 }, shard_1: { lunar_shard: 4, coins: 100 } } },
  glade_4: { guard: 'guard_4', barrier: null, seal: 'seal_glade_4', nodes: { pollen_1: { mill_pollen: 3, coins: 120 }, pollen_2: { mill_pollen: 3, coins: 120 } }, pact: { night_bloom_1: { night_bloom: 3, coins: 90 } } },
};

const hitbox = (texture, own) => own ?? manifest.assets[texture]?.hitbox ?? null;
const asBlock = (x, y, hb) => (hb && hb.w > 0 && hb.h > 0 ? { x, y, w: hb.w, h: hb.h, offsetY: hb.offsetY || 0 } : null);

/** Точки интерактива поляны: то, к чему герой подходит по тапу. */
function interactives(L) {
  const out = L.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, texture: n.texture }));
  if (L.pactNode) out.push({ id: L.pactNode.id, x: L.pactNode.x, y: L.pactNode.y, texture: L.pactNode.texture });
  out.push({ id: L.guard.id, x: L.guard.x, y: L.guard.y, texture: L.guard.texture });
  if (L.barrier) out.push({ id: L.barrier.id, x: L.barrier.x, y: L.barrier.y, texture: L.barrier.texture });
  out.push({ id: L.hiddenSeal.id, x: L.hiddenSeal.x, y: L.hiddenSeal.y, texture: 'prop_alien_seal', flat: true });
  if (L.hearth) out.push({ id: 'baker_hearth', x: L.hearth.x, y: L.hearth.y, texture: 'prop_baker_hearth' });
  if (L.millProp) out.push({ id: L.millProp.id, x: L.millProp.x, y: L.millProp.y, texture: L.millProp.texture, hb: L.millProp.hitbox });
  out.push({ id: 'back_to_hub', x: L.signpost.x, y: L.signpost.y, texture: 'decor_signpost' });
  return out;
}

/** Препятствия сцены: как их собирает GladeScene в выбранном виде (живопись или тайлы). */
function obstaclesFor(L, painted) {
  const obs = [...waterBlocks(L.water)];
  if (painted) obs.push(...(L.blocks || []));
  const trees = painted ? L.fgTrees : [...L.fgTrees, ...L.fallback.trees];
  for (const t of trees) obs.push(asBlock(t.x, t.y, hitbox(t.texture)));
  if (!painted) {
    for (const d of L.fallback.decor) if (d.collides !== false) obs.push(asBlock(d.x, d.y, hitbox(d.texture)));
  }
  for (const p of interactives(L)) if (!p.flat && p.id !== 'baker_hearth') obs.push(asBlock(p.x, p.y, hitbox(p.texture, p.hb)));
  if (L.barrier) obs.push(asBlock(L.barrier.chest.x, L.barrier.chest.y, hitbox('prop_chest_closed')));
  return obs.filter(Boolean);
}

const inRect = (x, y, b) => x >= b.x - b.w / 2 && x <= b.x + b.w / 2 && y >= b.y - b.h && y <= b.y;

test('Постоянные ID и награды узлов прежние', () => {
  assert.deepEqual(Object.keys(layouts.glades), ['glade_1', 'glade_2', 'glade_3', 'glade_4']);
  for (const [gid, pin] of Object.entries(PINNED)) {
    const L = layouts.glades[gid];
    assert.equal(L.guard.id, pin.guard, gid);
    assert.equal(L.barrier?.id ?? null, pin.barrier, gid);
    assert.equal(L.hiddenSeal.id, pin.seal, gid);
    assert.deepEqual(Object.fromEntries(L.nodes.map((n) => [n.id, n.reward])), pin.nodes, gid);
    if (pin.pact) assert.deepEqual({ [L.pactNode.id]: L.pactNode.reward }, pin.pact);
  }
});

test('Мир 960×1440 — пропорция картины 1024×1536', () => {
  assert.equal(world.w / world.h, 1024 / 1536);
  const b = world.walkBounds;
  assert.ok(b.minX > 0 && b.maxX < world.w && b.minY > 0 && b.maxY < world.h);
});

test('Точки внутри области ходьбы, не в воде и не в нарисованных стенах', () => {
  const b = world.walkBounds;
  for (const [gid, L] of Object.entries(layouts.glades)) {
    const walls = [...waterBlocks(L.water), ...(L.blocks || [])];
    for (const p of [...interactives(L), { id: 'heroStart', ...L.heroStart }]) {
      assert.ok(p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY, `${gid}/${p.id} вне области ходьбы`);
      for (const w of walls) assert.ok(!inRect(p.x, p.y, w), `${gid}/${p.id} внутри ${w.note || 'воды'}`);
    }
  }
});

test('Точки не налезают друг на друга', () => {
  for (const [gid, L] of Object.entries(layouts.glades)) {
    const pts = interactives(L);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        assert.ok(d >= 70, `${gid}: ${pts[i].id} и ${pts[j].id} ближе 70 px (${Math.round(d)})`);
      }
    }
  }
});

test('До каждой точки можно дойти от старта (живописный и запасной вид)', () => {
  for (const [gid, L] of Object.entries(layouts.glades)) {
    for (const painted of [true, false]) {
      const obs = obstaclesFor(L, painted);
      for (const p of interactives(L)) {
        const hb = hitbox(p.texture, p.hb);
        // как WorldStage.walkToProp: точка на полу перед предметом
        const goal = { x: p.x, y: Math.min(world.walkBounds.maxY, p.y + (hb?.h ? hb.h * 0.6 + 22 : 26)) };
        const route = findPath(L.heroStart, goal, obs, world.walkBounds, 14);
        const end = route.at(-1) || L.heroStart;
        const reach = Math.hypot(end.x - p.x, end.y - p.y);
        assert.ok(route.length && reach <= 86, `${gid}/${p.id} недостижим (${painted ? 'картина' : 'тайлы'}), конец пути в ${Math.round(reach)} px`);
      }
    }
  }
});

test('Запасной террейн собран из той же раскладки, тайлы есть в манифесте', () => {
  for (const [gid, L] of Object.entries(layouts.glades)) {
    for (const ch of [null, 'exile', 'pact']) {
      const t = fallbackTerrain(L, ch);
      assert.ok(manifest.assets[t.groundTile], `${gid}: ${t.groundTile}`);
      for (const p of t.paths) assert.ok(manifest.assets[p.tile], `${gid}: ${p.tile}`);
      assert.equal(t.paths.length, 1 + (L.branches?.length || 0));
      assert.equal(t.ponds.length, L.water.length);
    }
    for (const t of [...L.fgTrees, ...L.fallback.trees, ...L.fallback.decor]) assert.ok(manifest.assets[t.texture], `${gid}: ${t.texture}`);
  }
});

test('Фон: Поляна 4 по развилке, картина включается только флагом paintedGlade, грузится лениво', () => {
  const g4 = layouts.glades.glade_4;
  assert.equal(gladeBgKey(g4, null), 'bg_glade_4_dusk');
  assert.equal(gladeBgKey(g4, 'exile'), 'bg_glade_4_bright');
  assert.equal(gladeBgKey(g4, 'pact'), 'bg_glade_4_pact');
  for (const L of Object.values(layouts.glades)) {
    for (const key of new Set([L.bgKey, ...Object.values(L.bgByChoice || {})])) {
      const e = manifest.assets[key];
      assert.ok(e, key);
      assert.equal(e.lazy, true, `${key} не грузится на старте`);
      assert.equal(isPaintedGlade(manifest, key), e.paintedGlade === true, key);
    }
  }
});

test('Пакет 3 описывает все картины полян и спрайты узлов; схемы для художника на месте', () => {
  const p3 = specs.p3;
  const keys = new Set(p3.flatMap((s) => s.keys || [s.key]));
  for (const [gid, L] of Object.entries(layouts.glades)) {
    for (const key of [L.bgKey, ...Object.values(L.bgByChoice || {})]) {
      const s = p3.find((x) => x.key === key);
      assert.ok(s && s.kind === 'world' && s.extra.paintedGlade && s.extra.lazy, key);
    }
    for (const n of [...L.nodes, ...(L.pactNode ? [L.pactNode] : [])]) assert.ok(keys.has(n.texture), n.texture);
    for (const t of L.fgTrees) assert.ok(keys.has(t.texture), t.texture);
    assert.ok(fs.existsSync(path.join(root, `art/schemes/scheme_${gid}.png`)), `art/schemes/scheme_${gid}.png`);
  }
  for (const k of ['prop_hot_spring', 'prop_frozen_spring', 'prop_chest_closed', 'prop_chest_open', 'prop_baker_hearth', 'prop_baker_hearth_lit']) assert.ok(keys.has(k), k);
});

console.log(`\n✓ Раскладка Полян v2: ${passed} проверок пройдено.`);
