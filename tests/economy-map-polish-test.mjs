import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latePlan } from '../src/economy/lateWorld.js';
import { approach, navigation, start, terrain, tradeSites } from '../src/economy/worldData.js';
import { distToRoad, distToWater, onWater } from '../src/world/terrain.js';
import { walkPath } from '../src/economy/world.js';

// Check the actual low portion of the drawn building, rather than its canopy.
const landProps = new Set(['city_walk_fence_wood', 'old-mill', 'inn', 'warehouse',
  'house', 'stable', 'fair-stall', 'guildHall', 'apothecary', 'bakery', 'council',
  'craft', 'cottages', 'iva_hut', 'plant-bed']);
test('Fences and building foundations stand on dry land on all large maps', () => {
  for (const id of ['road', 'station', 'town']) {
    const plan = latePlan(id);
    for (const p of plan.props.filter(p => landProps.has(p.k))) {
      for (const dx of [-.4, 0, .4]) for (const dy of [.05, .25, .4]) {
        assert.ok(!onWater(plan.terrain,p.x + p.w*dx,p.y - p.h*dy),
          id + ': ' + p.k + ' at ' + p.x + ',' + p.y + ' has a submerged foundation');
      }
    }
  }
});

test('All permanent business investments occupy dry ground beside, not on, main roads', () => {
  const state = { free:{ expansion:{ swamp:{ owl:true }, trade:{ opened:true,
    owned:{log:true,still:true,annex:true,pollinators:true} } } } };
  const nav = navigation(null,state);
  for (const p of tradeSites(state)) {
    assert.ok(distToRoad(terrain,p.x,p.y-10)>20,
      p.id + ' foundation must not occupy a road');
    assert.ok(distToWater(terrain,p.x,p.y-10)>20,
      p.id + ' foundation must be dry');
    assert.ok(walkPath(nav,start,approach(p))?.complete,p.id + ' visit');
    assert.ok(walkPath(nav,approach(p),start)?.complete,p.id + ' return');
  }
});
