import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPath } from '../src/world/nav.js';
import { SCENE_LAYOUT, SCENE_RESOURCES, sceneApproach, sceneNav, sceneRange, sceneDistance } from '../src/economy/expansionWorld.js';

test('Every regional resource has a finite reachable approach in its unlocked scene', () => {
  const unlocked = { forest: { restored: true }, swamp: { water: true, roots: true }, late:{road:{roots:true}} };
  for (const [scene, resources] of Object.entries(SCENE_RESOURCES)) {
    const nav = sceneNav(scene, unlocked);
    for (const resource of resources) {
      const label = scene + '/' + resource.id;
      const target = sceneApproach(resource);
      assert.ok(Number.isFinite(target.x) && Number.isFinite(target.y), label);
      assert.ok(sceneDistance(target, resource) < sceneRange, label + ': out of reach');
      assert.ok(findPath(nav, SCENE_LAYOUT[scene].spawn, target)?.complete, label + ': blocked approach');
    }
  }
});

import { EXPANSION_PORTALS, sceneWithinReach } from '../src/economy/expansionWorld.js';
import { approach, navigation, start } from '../src/economy/worldData.js';
import { walkPath, clearSegment, slideFeet } from '../src/economy/world.js';
import { followFox, resetAlly } from '../src/economy/springWorld.js';

const open = { forest: { restored: true }, swamp: { water: true, roots: true }, late:{road:{roots:true}} };
const feet = g => (x,y) => {
  const i = Math.round((x-g.x)/g.cell), j = Math.round((y-g.y)/g.cell);
  return i>=0 && i<g.cols && j>=0 && j<g.rows && !g.blocked[j*g.cols + i];
};

function assertRoute(g, start, end, label) {
  const free = feet(g);
  assert.ok(free(start.x, start.y), label + ': unsafe origin');
  const route = walkPath(g,start,end);
  assert.ok(route?.complete, label + ': unreachable');
  let prev = start;
  for (const point of route.points) {
    assert.ok(clearSegment(prev,point,free), label + ': corner-cutting');
    prev = point;
  }
  assert.ok(sceneDistance(prev,end)<.01, label + ': wrong endpoint');
}

test('All physical routes between entrances, controls, resources and exits stay on the ground', () => {
  for (const [scene, { spawn, controls }] of Object.entries(SCENE_LAYOUT)) {
    const nav = sceneNav(scene,open);
    const points = { spawn };
    for (const p of [...Object.values(controls), ...(SCENE_RESOURCES[scene] || [])]) {
      const q = sceneApproach(p);
      assert.ok(sceneWithinReach(q,p), scene + '/' + p.id + ': must be usable from the approach');
      points[p.id] = q;
      if (p.landing) points['return-' + p.id] = p.landing;
    }
    for (const [source, a] of Object.entries(points)) for (const [target,b] of Object.entries(points)) {
      if (source !== target) assertRoute(nav, a,b, scene + ': ' + source + ' → ' + target);
    }
  }
});

test('River, flowerbeds, trees, plinths, walls and braziers never become passable after solving a puzzle', () => {
  const forbidden = {
    garden: [[541,324],[611,936],[170,475],[523,620],[461,427]],
    mill: [[569,819],[611,487],[560,900],[161,366],[420,612],[311,687],[425,800],[188,602],[358,934]],
    chamber: [[394,269],[167,832],[361,773],[555,819],[45,670]],
    forest: [[324,388],[396,316],[484,702],[166,852]],
    swamp: [[500,750],[441,834],[265,517],[537,395],[457,899]],
  };
  for (const [scene,blocked] of Object.entries(forbidden)) {
    const free = feet(sceneNav(scene,open));
    for (const [x,y] of blocked) assert.equal(free(x,y),false,scene + ': '+x+','+y);
  }
  assert.ok(feet(sceneNav('mill',open))(264,1000), 'mill path');
  assert.ok(feet(sceneNav('swamp',open))(240,680), 'swamp bank');
});

test('The forest track, stepping stones and willow bridge open in physical sequence', () => {
  const reachable = (name, state, id) => {
    const scene = SCENE_LAYOUT[name];
    const g = sceneNav(name,{[name]:state});
    return !!walkPath(g,scene.spawn,sceneApproach(scene.controls[id]))?.complete;
  };
  assert.ok(!reachable('forest',{},'passage-swamp'));
  assert.ok(reachable('forest',{restored:true},'passage-swamp'));
  assert.ok(!reachable('swamp',{},'swamp-roots'));
  assert.ok(reachable('swamp',{water:true},'swamp-roots'));
  assert.ok(!reachable('swamp',{water:true},'owl'));
  assert.ok(reachable('swamp',{water:true,roots:true},'owl'));
  assert.ok(!sceneWithinReach({x:300,y:970},SCENE_LAYOUT.swamp.exit));
  assert.ok(sceneWithinReach({x:300,y:1110},SCENE_LAYOUT.swamp.exit), 'whole road width works with joystick');
});

test('Joystick steps cannot tunnel across river banks or through the bedroom pillow', () => {
  const village = navigation(null,{free:{adventure:{},expansion:{lens:{owned:true}}}});
  for (const p of Object.values(EXPANSION_PORTALS)) {
    assertRoute(village,start,approach(p),p.id);
    assertRoute(village,p.landing,start,'return from '+p.id);
  }
  assert.equal(feet(navigation())(720,5148),false);
  for(const [g, origin, delta] of [
    [village, {x:900,y:5148}, [-350,0]],
    [sceneNav('mill',open), {x:264,y:1000}, [510,0]],
    [sceneNav('swamp',open), {x:240,y:680}, [480,0]],
  ]) {
    const free = feet(g);
    assert.ok(free(origin.x,origin.y));
    const end = slideFeet(origin,...delta,free);
    assert.ok(clearSegment(origin,end,free));
    assert.ok(sceneDistance(origin,end)<180);
  }
});

test('A familiar spawns clear of the bed and rounds bends without clipping or teleporting', () => {
  const village = navigation(null,{free:{adventure:{},expansion:{lens:{owned:true}}}});
  const free = feet(village);
  const pet = { x: 810, y: 5223 };
  assert.ok(!free(pet.x,pet.y), 'old spawn is inside the bed mask');
  followFox(pet,start,null,1/30,true,free);
  assert.ok(clearSegment(start,pet,free) && sceneDistance(start,pet) >= 70);
  assert.equal(pet.moving,false);
  assert.equal(pet.pace,0);

  for (const [name, { spawn, controls }] of Object.entries(SCENE_LAYOUT)) {
    const nav = sceneNav(name,open), free = feet(nav);
    const stops = [...Object.values(controls), ...(SCENE_RESOURCES[name] || [])].map(sceneApproach);
    for (const rate of [30,60]) {
      const dt = 1/rate, hero = { ...spawn }, ally = resetAlly({},hero,free), trail = [];
      const tick = () => {
        const prev = { x:ally.x, y:ally.y };
        followFox(ally,hero,null,dt,false,free,null,trail);
        assert.ok(clearSegment(prev,ally,free), name + ': clipped scenery');
        assert.ok(sceneDistance(prev,ally) <= 352*dt + 1e-6, name + ': teleported');
        assert.ok(sceneDistance(hero,ally) < 140, name + ': stuck behind obstacle');
      };
      for (const stop of [...stops,spawn]) {
        const route = walkPath(nav,hero,stop);
        assert.ok(route?.complete, name);
        for (const dest of route.points) {
          // Use the same short, newest-first foot trail as the live controls.
          const steps = Math.ceil(sceneDistance(hero,dest)/(230*dt));
          for (let i=0; i<steps; i++) {
            if (!trail.length || sceneDistance(hero,trail[0]) > 5) {
              trail.unshift({ x:hero.x, y:hero.y });
              if (trail.length > 48) trail.pop();
            }
            const f = Math.min(1,230*dt/sceneDistance(hero,dest));
            const dx = (dest.x-hero.x)*f, dy = (dest.y-hero.y)*f;
            hero.moving = true;
            hero.facing = Math.abs(dx)>Math.abs(dy) ? 'side' : dy>0 ? 'down' : 'up';
            hero.flip = hero.facing === 'side' && dx < 0;
            hero.x += dx; hero.y += dy;
            tick();
          }
        }
      }
      assert.ok(ally.walked > 0);
      hero.moving = false;
      for (let i=0; i<rate; i++) tick();
      assert.equal(ally.moving,false, name + ': stopped');
    }
  }
});
