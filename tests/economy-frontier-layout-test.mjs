import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { terrain, navigation, approach, start, tradeSites, villageDressing, millWheel, entities } from '../src/economy/worldData.js';
import { distToRoad, distToWater, onWater } from '../src/world/terrain.js';
import { sceneNav, sceneApproach, SCENE_LAYOUT, SCENE_RESOURCES, sceneWithinReach } from '../src/economy/expansionWorld.js';
import { clearSegment, walkPath } from '../src/economy/world.js';

const openEstate=()=>{
  const s=JSON.parse(readFileSync(new URL('./fixtures/economy-owl-7d7a535.json',import.meta.url)));
  s.free.expansion.trade={opened:true,owned:{log:true,still:true,annex:true,pollinators:true}};
  return s;
};

const ground=(g,x,y)=>{
  const i=Math.round((x-g.x)/g.cell),j=Math.round((y-g.y)/g.cell);
  return i>=0 && i<g.cols && j>=0 && j<g.rows && !g.blocked[j*g.cols+i];
};
const samples=(x,y,w,h)=>[[-.5,0],[.5,0],[0,.5],[-.5,1],[.5,1]].map(([u,v])=>[x+u*w,y-v*h]);

test('Owned production buildings sit on dry parcels with a clear working approach, never on a lane',()=>{
  const s=openEstate(), g=navigation(s.bed,s);
  const items=tradeSites(s);
  assert.deepEqual(items.map(p=>p.id),['late-shop','trade-log','trade-still','trade-annex','trade-hive']);
  for(const p of items){
    for(const [x,y] of samples(p.x,p.y,p.w*.85,p.h*.49)){
      assert.ok(distToRoad(terrain,x,y)>10,p.id+' overlaps a dirt lane');
      assert.ok(distToWater(terrain,x,y)>19,p.id+' overlooks water without dry footing');
    }
    const a=approach(p);
    assert.ok(Math.hypot(a.x-p.x,a.y-p.y)<=125,p.id+' too far to interact');
    const r=walkPath(g,start,a);
    assert.ok(r?.complete,p.id+' approach cannot be reached');
    let last=start;
    for(const pt of r.points){
      assert.ok(clearSegment(last,pt,(x,y)=>ground(g,x,y)),p.id+' walks through a footprint');
      last=pt;
    }
  }
  // Existing orders, neighbors and the upper mushrooms still work at the
  // same save IDs when these parcels are fully occupied.
  for(const p of entities(s).filter(q=>q.source||q.resident||q.portal||q.id==='cart'))
    assert.ok(walkPath(g,start,approach(p))?.complete,p.id+' is blocked by a later improvement');
});

test('All village fences, light posts and porch objects have dry feet, while the wheel turns in the actual stream',()=>{
  for(const [id,x,y,,,w,h] of villageDressing)
    for(const [a,b] of samples(x,y,w,h))
      assert.ok(!onWater(terrain,a,b),id+' stands in water');
  const { x, y, h }=millWheel;
  assert.ok(onWater(terrain,x,y+h*.45),'the bottom blades must dip into the channel');
  assert.equal(ground(navigation(null,openEstate()),x,y+h*.45),false);
  assert.ok(!onWater(terrain,x-91,y+7),'the bearing joins the mill on the dry bank');
});

test('Moving the forest boulder preserves the physical track and the swamp clues have safe approaches',()=>{
  const state=openEstate(), e=state.free.expansion;
  const g=sceneNav('forest',e), stone=SCENE_LAYOUT.forest.controls['tree-stones'];
  assert.equal(ground(g,stone.drop.x,stone.drop.y+7),false,'The rock is solid at its new location');
  assert.ok(walkPath(g,SCENE_LAYOUT.forest.spawn,sceneApproach(SCENE_LAYOUT.forest.controls['passage-swamp']))?.complete);
  const swim=sceneNav('swamp',e);
  for(const p of SCENE_RESOURCES.swamp){
    assert.ok(sceneWithinReach(sceneApproach(p),p),p.id+' out of reach from the bank');
    assert.ok(walkPath(swim,SCENE_LAYOUT.swamp.spawn,sceneApproach(p))?.complete,p.id+' inaccessible');
  }
});

test('A detour around one town corner cannot cut across the next obstacle',()=>{
  // Two real blocked cells from the old fair-stall → council walk, isolated
  // so this still tests the router if the artist rearranges the street.
  const g={x:1992,y:1608,cols:19,rows:26,cell:12,blocked:new Uint8Array(19*26)};
  g.blocked[8+7*g.cols]=1;
  g.blocked[6+11*g.cols]=1;
  const start={x:2052,y:1848}, end={x:2088,y:1644};
  const r=walkPath(g,start,end);
  assert.ok(r?.complete);
  let at=start;
  for(const p of r.points){
    assert.ok(clearSegment(at,p,(x,y)=>ground(g,x,y)), 'unsafe leg '+JSON.stringify([at,p]));
    at=p;
  }
  assert.deepEqual(at,end);
});

