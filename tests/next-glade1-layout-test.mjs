/** Реальная карта после применения правок редактора: след и тайники ведут на сушу. */
import assert from 'node:assert/strict';
import { INTERACTIVES, ENEMY_SPAWNS } from '../src/next/config/world.layout.js';
import { DREAM_SPOTS, EMBER_ROAD, EMBER_STREAM, EVENT_SPOTS, PASS_LANDING } from '../src/next/config/emberTrail.js';
import { applyPos, resolveMap } from '../src/next/world/mapData.js';
import { buildTerrain } from '../src/next/world/terrain.js';
import { buildNav, findPath, lineClear } from '../src/next/world/nav.js';
import { collectSolids } from '../src/next/world/solids.js';
import { catmullRom } from '../src/next/world/geometry.js';

const map = resolveMap();
const interactives = applyPos(INTERACTIVES, map.pos), enemies = applyPos(ENEMY_SPAWNS, map.pos);
const { waterRects } = buildTerrain({ ROADS: map.roads, WATERS: map.waters });
const grid = (...skip) => buildNav({ width: 2860, height: 4800, solids: collectSolids({
  ...map, interactives, enemies, waterRects, skip: new Set(['corrupted_roots', ...skip]),
}) });
const nav = grid();
const clear = ([x, y], g = nav) => {
  const cell = [Math.round(x / g.cell), Math.round(y / g.cell)];
  return lineClear(g, cell, cell);
};
const from = { x: 400, y: 4120 };
const byId = new Map([...interactives, ...enemies].map(o => [o.id, o]));
const road = catmullRom(EMBER_ROAD, 16);
for (const xy of road) assert.ok(clear(xy), 'Главный след перекрыт: ' + xy);
for (const e of enemies.filter(e => e.kind === 'zone_group' && e.glade === 'glade_1'))
  assert.ok(road.every(([x, y]) => Math.hypot(x - e.x, y - e.y) > e.radius + e.wander), e.id + ': бой вне дороги');
for (const xy of catmullRom(EMBER_STREAM, 8).slice(1, -1)) assert.ok(!clear(xy), 'Ручей должен быть преградой');
for (const xy of [...Object.values(EVENT_SPOTS), ...Object.values(DREAM_SPOTS)].flat())
  assert.ok(clear(xy), 'Тайник или встреча на препятствии: ' + xy);
for (const id of ['seal_glade_1', 'g1a_cocoon', 'g1a_lock', 'g1a_cache', 'g1b_heart', 'clue_thorns_soot', 'guard_1', 'g1_ember_pass', 'g1_oak_pass']) {
  const o = byId.get(id);
  const end = findPath(nav, from, o)?.end;
  assert.ok(end && Math.hypot(end.x - o.x, end.y - o.y) <= o.radius, 'Не дойти пешком до ' + id);
}
const pass = byId.get('g1_ember_pass');
assert.ok(!clear([pass.x, pass.y]) && clear([pass.x, pass.y], grid(pass.id)), 'Поджог снимает реальный блок');
for (const [arrival, id] of [[PASS_LANDING.oak, 'g1b_heart'], [PASS_LANDING.bakery, 'village_oven']]) {
  const o = byId.get(id);
  assert.ok(clear([arrival.x, arrival.y]) && Math.hypot(o.x - arrival.x, o.y - arrival.y) <= o.radius, 'Выход рядом с ' + id);
}
console.log('  ✓ Опушка: след проходим, ручей физический, 9 доступных целей, корни и оба выхода хода');
