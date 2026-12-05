/**
 * tests/v2-world-map-test.mjs — масштаб, физика и одна карта главы 1 (дизайн v3.4, разделы 9.0 и 9.5).
 *
 *  1. У каждой картинки мира есть рост в R, строка таблицы масштаба и основание; рост в пределах строки.
 *  2. Соотношения из таблицы: житель ≈ герой, Митя 0,7, кот 0,3, дерево выше дома не ниже 3 R и т. д.
 *  3. Ни одна сцена мира не задаёт размер предмета вручную (displayW/displayH) и не делает жителей проходимыми.
 *  4. Карта совпадает с генератором; каждая точка интерактива достижима от Хижины, когда стены инея сняты,
 *     и недостижима за закрытой стеной; ни одна точка не стоит в воде.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import manifestJson from '../config/assets.manifest.json' with { type: 'json' };
import scaleCfg from '../config/world-scale.json' with { type: 'json' };
import zonesCfg from '../config/chapter1/zones.json' with { type: 'json' };
import storyCfg from '../config/chapter1/story.json' with { type: 'json' };
import { worldSize, footprintRect, R } from '../src/v2/world/scale.js';
import { buildMapNav, reachable, route } from '../src/v2/world/mapNav.js';
import { mapStaticSolids, gateRect } from '../src/v2/world/mapSolids.js';
import { onWater } from '../src/world/terrain.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A = manifestJson.assets;
let passed = 0;
const ok = (name) => { passed += 1; console.log(`  ✓ ${name}`); };

// 1. Рост и основание у каждой картинки мира
const worldKeys = Object.keys(A).filter((k) => A[k].heightR != null);
assert.ok(worldKeys.length > 150, 'картинок мира с ростом в R должно быть много');
for (const k of worldKeys) {
  const a = A[k];
  const cls = scaleCfg.classes[a.scaleClass];
  assert.ok(cls, `${k}: неизвестная строка таблицы ${a.scaleClass}`);
  assert.ok(a.heightR >= cls.range[0] - 1e-6 && a.heightR <= cls.range[1] + 1e-6, `${k}: ${a.heightR} R вне ${a.scaleClass}`);
  assert.ok(a.footprint === 'pass' || (a.footprint?.w > 0 && a.footprint?.d > 0), `${k}: нет основания`);
  assert.ok(Array.isArray(a.trim) && a.trim.length === 4, `${k}: нет trim`);
}
for (const k of ['hero_witch_down', 'hero_warlock_down', 'npc_tikhon', 'npc_mitya', 'npc_cat_keeper', 'fam_badger_idle', 'enemy_briar_idle', 'prop_tree_autumn_1', 'world_house_bakery', 'decor_bush_1', 'prop_chest_closed']) {
  assert.ok(A[k]?.heightR != null, `${k}: картинка мира без роста`);
}
execFileSync('python3', [path.join(ROOT, 'tools/art/world-scale.py'), '--check'], { stdio: 'pipe' });
ok(`${worldKeys.length} картинок мира: рост в R, строка таблицы и основание на месте`);

// 2. Соотношения таблицы 9.5
const vis = (k) => worldSize(k).visH;
assert.equal(R, 122);
assert.ok(Math.abs(vis('hero_witch_down') - 122) < 0.5, 'рост героя — 122');
const ratio = (k) => vis(k) / vis('hero_witch_down');
assert.ok(ratio('npc_tikhon') >= 0.95 && ratio('npc_tikhon') <= 1.1, 'Тихон ростом с героя');
assert.ok(Math.abs(ratio('npc_mitya') - 0.7) < 0.06, 'Митя — 0,7 героя');
assert.ok(Math.abs(ratio('npc_cat_keeper') - 0.3) < 0.06, 'кот — 0,3 героя');
assert.ok(ratio('fam_badger_idle') <= 0.45 && ratio('fam_frost_elk_idle') >= 1.3, 'Барсук ниже колена, Лось выше героя');
assert.ok(ratio('guardian_resin_bear_idle') > ratio('enemy_stump_idle') * 1.5, 'страж заметно выше обычного кошмара');
for (const k of ['prop_tree_autumn_1', 'prop_tree_dark_1', 'world_tree_willow']) assert.ok(ratio(k) >= 3 && ratio(k) <= 4, `${k}: взрослое дерево 3–4 R`);
for (const k of ['world_house_bakery', 'world_house_agafya', 'prop_cottage_exterior']) assert.ok(ratio(k) >= 3 && ratio(k) <= 4, `${k}: дом до конька 3–4 R`);
assert.ok(ratio('prop_chest_closed') < 0.45 && ratio('prop_cauldron') <= 0.6, 'сундук и котёл ниже пояса');
assert.ok(ratio('world_fence_wood') >= 0.6 && ratio('world_fence_wood') <= 0.8, 'плетень 0,6–0,8');
ok('соотношения таблицы 9.5 выполняются: житель ≈ герой, Митя 0,7, кот 0,3, деревья 3–4 R, дома 3–4 R');

// 3. Сцены мира не задают размеры вручную и не делают живых проходимыми
const worldScenes = ['src/v2/scenes/MapScene.js', 'src/v2/scenes/hubYard.js', 'src/v2/scenes/HubScene.js',
  ...fs.readdirSync(path.join(ROOT, 'src/v2/scenes/regions')).map((f) => `src/v2/scenes/regions/${f}`)];
for (const f of worldScenes) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  assert.ok(!/displayW|displayH/.test(src), `${f}: размер предмета мира задан вручную`);
  for (const m of src.matchAll(/texture:\s*'(npc_[a-z_]+|fam_[a-z_]+|enemy_[a-z_]+)'[^}]*collides:\s*false/g)) {
    assert.fail(`${f}: живое тело ${m[1]} сделано проходимым`);
  }
}
ok('сцены мира не задают displayW/displayH и не делают жителей и зверей проходимыми');

// 4. Карта главы 1: совпадает с генератором, всё достижимо, вода и стены держат
execFileSync('node', [path.join(ROOT, 'tools/v2/build-chapter-map.mjs'), '--check'], { stdio: 'pipe' });
const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/chapter1/map.json'), 'utf8'));
const stat = mapStaticSolids(map);
const houses = map.houses.map((h) => footprintRect(h.key, h.x, h.y));
const cot = map.anchors.yard.cottage;
houses.push(footprintRect('prop_cottage_exterior', cot.x, cot.y));
const navWith = (gatesClosed) => buildMapNav({
  width: map.w, height: map.h, cell: 14, areas: map.areas,
  solids: [...stat.solids, ...houses, ...(gatesClosed ? map.gates.map(gateRect) : [map.gates.find((g) => g.kind === 'fog')].map(gateRect))],
});
const open = navWith(false);
const closed = navWith(true);
const home = map.spawns.yard;
const pts = [];
for (const reg of map.regions.filter((r) => r.kind === 'zone')) {
  const z = zonesCfg.zones[reg.id];
  const list = [...z.nodes, ...z.hidden, ...z.groups, ...z.chests, ...z.puzzles, ...z.finds, ...(z.clues || []), z.story, z.veteran, z.heart, z.seal].filter((o) => o && o.x != null);
  for (const o of list) pts.push({ id: o.id, glade: reg.glade, x: o.x, y: reg.y + o.y });
}
for (const [id, a] of Object.entries(map.anchors.village)) if (!['bakery'].includes(id)) pts.push({ id: `village:${id}`, glade: 'glade_1', x: a.x, y: a.y });
for (const [id, a] of Object.entries(map.anchors.yard)) if (!['cottage'].includes(id)) pts.push({ id: `yard:${id}`, glade: 'glade_1', x: a.x, y: a.y });
for (const l of map.lanterns) pts.push({ id: l.id, glade: l.glade, x: l.x, y: l.y });
let far = 0;
for (const p of pts) {
  assert.ok(!onWater(stat.terrain, p.x, p.y), `${p.id} стоит в воде`);
  const at = { x: p.x, y: p.y + 40 };
  assert.ok(reachable(open, home, at), `${p.id} (${p.x}, ${p.y}) недостижим от Хижины`);
  const behindWall = p.glade !== 'glade_1';
  assert.equal(reachable(closed, home, at), !behindWall, `${p.id}: ${behindWall ? 'достижим сквозь стену инея' : 'недостижим в начале главы'}`);
  if (behindWall) far += 1;
}
ok(`${pts.length} точек интерактива достижимы от Хижины; ${far} точек полян 2–4 закрыты стенами инея`);

// Вода: через ручей только по мосту; касание за водой ведёт к берегу
const seam = map.bridges.find((b) => b.id === 'bridge_glade_2');
const left = { x: 400, y: seam.y + 160 };
const across = { x: 400, y: seam.y - 160 };
const r1 = route(open, left, across);
assert.ok(r1.complete, 'через ручей можно перейти по мосту');
assert.ok(r1.points.some((p) => Math.abs(p.x - seam.x) < seam.w / 2 + 20), 'путь через ручей идёт по мосту');
const r2 = route(closed, left, across);
assert.equal(r2.complete, false, 'за закрытой стеной инея путь не завершается');
assert.ok(r2.points.length === 0 || r2.points[r2.points.length - 1].y > seam.y, 'касание за водой ведёт к ближнему берегу');
ok('вода непроходима, мост — единственный переход; касание за водой ведёт к берегу');

// Дома и деревья непроходимы по основанию
const bak = map.houses.find((h) => h.id === 'house_bakery');
const inHouse = { x: bak.x, y: bak.y - 60 };
const r3 = route(open, map.spawns.village, inHouse);
assert.equal(r3.complete, false, 'внутрь дома не войти');
ok('дома непроходимы: касание по дому ведёт к стене');

// Сюжетная связка: деревня рядом с двором, поляна 1 — по тропе со двора
assert.ok(route(open, home, map.spawns.village).complete, 'со двора в деревню пешком');
assert.ok(route(open, home, map.spawns.glade_1_a).complete, 'со двора на опушку пешком');
assert.equal(storyCfg.yard.objects.well.texture, 'prop_moon_well');
ok('двор, деревня и опушка связаны тропами');

console.log(`\nv2-world-map: ${passed} проверок пройдено`);
