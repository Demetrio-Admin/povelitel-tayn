/** Сетка берётся с опубликованными правками редактора: тестируем реальные проёмы, не эскиз. */
import assert from 'node:assert/strict';
import { HUT, WORLD, INTERACTIVES, ENEMY_SPAWNS } from '../src/next/config/world.layout.js';
import { WAKE_POINT, PORCH } from '../src/next/config/prologue.js';
import { CH1_HOUSES } from '../src/next/config/chapter1.plan.js';
import { applyPos, resolveMap } from '../src/next/world/mapData.js';
import { buildTerrain } from '../src/next/world/terrain.js';
import { buildNav, findPath, lineClear } from '../src/next/world/nav.js';
import { collectSolids, propSolid } from '../src/next/world/solids.js';
import { catmullRom, pointInPolygon } from '../src/next/world/geometry.js';

const map = resolveMap();
const interactives = applyPos(INTERACTIVES, map.pos);
const byId = new Map(interactives.map(p => [p.id, p]));
const terrain = buildTerrain({ ROADS: map.roads, WATERS: map.waters });
const solids = collectSolids({ ...map, interactives, enemies: applyPos(ENEMY_SPAWNS, map.pos), waterRects: terrain.waterRects });
const grid = buildNav({ x: 0, y: 4000, width: 3600, height: 1600, solids });
const cell = ({ x, y }) => [Math.round(x / grid.cell), Math.round((y - grid.y) / grid.cell)];
const reach = (from, id) => {
  const obj = byId.get(id);
  const end = findPath(grid, from, obj)?.end;
  assert.ok(end && Math.hypot(end.x - obj.x, end.y - obj.y) <= (obj.radius || 95), 'Недоступно: ' + id);
  return end;
};

assert.ok(HUT.w * HUT.h >= 350000);
assert.equal(map.props.filter(p => p.fill && p.x >= HUT.x && p.x <= HUT.x + HUT.w && p.y >= HUT.y && p.y < HUT.y + HUT.h).length, 0);
assert.ok(lineClear(grid, cell(WORLD.playerStart), cell(PORCH)), 'Пюпитр и котёл не загораживают прямой выход');
let cursor = WAKE_POINT;
for (const id of ['porch_badger', 'porch_seal', 'magic_book', 'brew_herb_1', 'brew_herb_2', 'house_cauldron',
  'yard_tikhon', 'village_oven', 'ch1_agafya', 'ch1_savva', 'ch1_gordey', 'ch1_mitya', 'ch1_frol']) cursor = reach(cursor, id);

const houses = map.props.filter(p => p.id.startsWith('ch1_house_'));
assert.equal(houses.length, CH1_HOUSES.length);
for (const p of houses) {
  const doorstep = { x: p.x, y: p.y + 48 };
  const branch = terrain.roads.find(r => r.id === p.id.replace('ch1_', 'ch1_r_'));
  assert.ok(branch?.seamless && pointInPolygon(doorstep.x, doorstep.y, branch.poly), p.id + ': ступенька на дорожке');
  assert.ok(findPath(grid, PORCH, doorstep)?.complete, p.id + ': можно встать перед дверью');
  // Никакая улица не ныряет под чужой фасад.
  const box = propSolid(p);
  for (const r of map.roads.filter(r => r.verge && r.id !== branch.id)) {
    for (const [x, y] of catmullRom(r.pts, 12)) {
      assert.ok(x < box.x || x > box.x + box.w || y < box.y || y > box.y + box.h, r.id + ': проходит сквозь ' + p.id);
    }
  }
}
console.log('  ✓ Пролог: свободный выход, маршрут от кровати до жителей, шесть открытых дворов, улицы без пересечений с фасадами');
