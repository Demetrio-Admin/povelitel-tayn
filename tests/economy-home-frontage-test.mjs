import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAMERA } from '../src/config/game.config.js';
import { CHAMBER_CACHE, SCENE_LAYOUT, sceneApproach, sceneNav } from '../src/economy/expansionWorld.js';
import { approach, entities, homeEntry, navigation, start, tradeSites } from '../src/economy/worldData.js';
import { clearSegment, homeCameraFocus, walkPath } from '../src/economy/world.js';

const owlSave = () => JSON.parse(readFileSync(new URL('./fixtures/economy-owl-7d7a535.json', import.meta.url)));
const freeAt = g => (x,y) => {
  const i=Math.round((x-g.x)/g.cell),j=Math.round((y-g.y)/g.cell);
  return i>=0 && i<g.cols && j>=0 && j<g.rows && !g.blocked[j*g.cols+i];
};
function route(g, a, b) {
  const r=walkPath(g,a,b);
  assert.ok(r?.complete, JSON.stringify({a,b}));
  for (const p of r.points) { assert.ok(clearSegment(a,p,freeAt(g))); a=p; }
  assert.deepEqual(a,b);
}

test('The doorway stays walkable and the camera follows the mage, not the house',()=>{
  const s=owlSave(), g=navigation(s.bed,s);
  const doorstep={x:homeEntry.x,y:homeEntry.step-25};
  route(g,start,doorstep);
  route(g,doorstep,start);
  assert.ok(!freeAt(g)(homeEntry.x+58,homeEntry.sill-22), 'posts have footing');
  for (const h of [1280,844*720/390,915*720/412]){
    const framing=homeCameraFocus(doorstep,h);
    const top=framing.y-h*CAMERA.heroScreenY;
    assert.ok(homeEntry.sill > doorstep.y && homeEntry.sill < top+h*.75, 'entrance is visible below the mage');
    assert.ok(doorstep.y > top+h*.19, 'walking hero stays out of the header');
    let prior=homeCameraFocus(start,h);
    for(let y=start.y-1;y>=homeEntry.apron-330;y--){
      const current=homeCameraFocus({x:start.x,y},h);
      assert.equal(current.y-prior.y, -1, 'no acceleration, drift or snap at the door');
      prior=current;
    }
    const meadow={x:homeEntry.x,y:homeEntry.apron-330};
    assert.deepEqual(homeCameraFocus(meadow,h),meadow);
    for (const y of [homeEntry.apron-175,homeEntry.apron,homeEntry.step])
      for (let x=homeEntry.x-410;x<=homeEntry.x+410;x+=5)
        assert.deepEqual(homeCameraFocus({x,y},h),{x,y},'passing the house must not pan or recenter the camera');
  }
});

test('The doctor and the player retain distinct, reachable storefronts; hiring selects the active seller',()=>{
  const s=owlSave(),e=s.free.expansion;
  for (const [owned, seller] of [[{},null],[{seller:true},'seller'],[{seller:true,clerk:true},'clerk']]){
    e.trade={opened:true,owned};
    const own=tradeSites(s).find(p=>p.id==='late-shop');
    const doctor=entities(s).find(p=>p.id==='cart');
    assert.equal(own.seller,seller);
    assert.equal(doctor.k,'stall');
    assert.ok(Math.abs(own.x-doctor.x) > (own.w+doctor.w)*.5);
    const g=navigation(s.bed,s);
    route(g,start,approach(own));
    route(g,approach(own),approach(doctor));
  }
});

test('After claiming the niche the chest occupies real floor and never blocks its neighbors',()=>{
  const s=owlSave(),e=s.free.expansion;
  const { x, y }=CHAMBER_CACHE;
  assert.ok(freeAt(sceneNav('chamber',e))(x,y-12),'the chest is placed on previously walkable floor');
  e.late={...e.late,niche:true};
  const g=sceneNav('chamber',e), room=SCENE_LAYOUT.chamber;
  assert.ok(!freeAt(g)(x,y-12),'the open chest cannot be walked through');
  for(const p of Object.values(room.controls)){
    const a=sceneApproach(p);
    route(g,room.spawn,a);
    route(g,a,sceneApproach(room.exit));
  }
});
