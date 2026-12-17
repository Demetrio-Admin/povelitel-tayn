import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SCENE_LAYOUT, SCENE_RESOURCES, sceneNav, sceneHit, sceneTargets, sceneApproach, sceneWithinReach} from '../src/economy/expansionWorld.js';
import {SWAMP_MAP, SWAMP_WORKS, SWAMP_EXTENSION, SWAMP_HOUSE_DOOR_X, swampTargets, swampBoards, swampCameraX, inSwampHouse} from '../src/economy/swampWorld.js';
import {walkPath, clearSegment, slideFeet} from '../src/economy/world.js';

const {spawn,exit,controls}=SCENE_LAYOUT.swamp;
const e=(owned={},region={})=>({
  swamp:{water:true,roots:true,herbalist:true,reflected:true,owl:true},
  swampRegion:{owned,...region},
});
const free=(g,x,y)=>{
  const i=Math.round((x-g.x)/g.cell),j=Math.round((y-g.y)/g.cell);
  return i>=0&&j>=0&&i<g.cols&&j<g.rows&&!g.blocked[j*g.cols+i];
};
function route(g,from,to,desc){
  assert.ok(free(g,from.x,from.y),desc+' origin not on ground');
  const r=walkPath(g,from,to);
  assert.ok(r?.complete,desc+' cannot reach '+JSON.stringify(to));
  for(const p of r.points){
    assert.ok(clearSegment(from,p,(x,y)=>free(g,x,y)),desc+' crosses a solid or water');
    from=p;
  }
  assert.deepEqual(from,to);
  return r;
}
const pick=(state,id)=>swampTargets(state).find(p=>p.id==='swamp-'+id);

test('The full swamp has two physical bridge gates and only one safe crossing',()=>{
  const dry=sceneNav('swamp',{swamp:{}}),ford=sceneNav('swamp',{swamp:{water:true}});
  const before=sceneNav('swamp',{swamp:{water:true,roots:true}});
  const water=sceneApproach(controls['swamp-water']), roots=sceneApproach(controls['swamp-roots']), owl=sceneApproach(controls.owl);
  route(dry,spawn,water,'Water before Kapel');
  assert.ok(!walkPath(dry,spawn,roots)?.complete,'Skipped the first damaged section');
  assert.ok(!free(dry,798,1174)&&free(ford,798,1174));
  route(ford,spawn,roots,'Reach second gap after the ford opens');
  assert.ok(!walkPath(ford,spawn,owl)?.complete,'Skipped the second gap');
  assert.ok(!free(ford,1247,1174)&&free(before,1247,1174));
  route(before,spawn,owl,'Walk from west bank to the owl');
  for(const g of [dry,ford,before]){
    assert.ok(!free(g,1018,910)&&!free(g,1018,1400),'Open water above or below the deck is walkable');
    const end=slideFeet({x:445,y:1400},500,0,(x,y)=>free(g,x,y));
    assert.ok(end.x>459&&end.x<580,'Joystick failed to stop at the west bank');
  }
});

test('After rescuing the owl the herbalist, ruins and return trip all use the same two banks',()=>{
  const old=e(), cur=e();
  old.swamp.owl=false;
  const before=sceneNav('swamp',old), after=sceneNav('swamp',cur);
  assert.equal(swampTargets(old).length,0);
  assert.deepEqual([before.x,before.y,before.cols,before.rows],[after.x,after.y,after.cols,after.rows]);
  const entry=pick(cur,'outpost'), back=pick(cur,'trail');
  assert.ok(entry.x<SWAMP_EXTENSION.x&&back.x>=SWAMP_EXTENSION.x,'Crossing signs are on the wrong banks');
  route(after,spawn,sceneApproach(entry),'Herbalist bank');
  route(after,sceneApproach(entry),entry.door,'Cross to the outpost');
  assert.ok(entry.door.x>=SWAMP_EXTENSION.x&&back.door.x<SWAMP_EXTENSION.x);
  route(after,entry.door,sceneApproach(back),'Return position');
  route(after,sceneApproach(back),back.door,'Return over causeway');
  route(after,back.door,sceneApproach(exit),'Forest path');
  for(const p of [...Object.values(controls),...SCENE_RESOURCES.swamp]){
    route(before,spawn,sceneApproach(p),p.id+' story access before the outpost');
    route(after,back.door,sceneApproach(p),p.id+' story access after the outpost');
  }
  for(let x=690;x<=1400;x+=10){
    assert.ok(free(after,x,1174),'Gap in the deck at '+x);
    assert.ok(!free(after,x,1400),'Water south of the deck is walkable at '+x);
  }
});

test('Each real prop has a clean tap and reachable feet, including the opposite basket bank',()=>{
  for(const owned of [{},{house:true,stall:true,plot:true},{house:true,stall:true,plot:true,gemglass:true,gemhearth:true}]){
    const state=e(owned,{basket:'traced',lights:{revealed:true,lanterns:['ring','notch']}});
    const g=sceneNav('swamp',state),targets=swampTargets(state);
    for(const p of targets){
      assert.equal(sceneHit(targets,p,.5)?.id,p.id,p.id+' shares a touch point');
      const a=sceneApproach(p);
      assert.ok(sceneWithinReach(a,p),p.id+' out of range at feet');
      route(g,spawn,a,p.id);
      if(p.door)route(g,a,p.door,p.id+' threshold');
    }
    const look=sceneApproach(pick(state,'basket-current')),ring=sceneApproach(pick(state,'basket-ring'));
    assert.ok(Math.hypot(look.x-ring.x,look.y-ring.y)>128);
    for(const key of ['stall','plot','contracts']){
      const {x,y}=SWAMP_WORKS[key];
      assert.ok(!free(g,x,y-19),key+' is solid');
    }
  }
});

test('Without reveal there are no real lamps; once aligned the niche stays walkable after the next shift',()=>{
  const state=e(), g=sceneNav('swamp',state);
  assert.ok(!pick(state,'lantern-ring')&&!pick(state,'niche'));
  state.swampRegion.lights={revealed:true,lanterns:['notch']};
  assert.ok(pick(state,'lantern-ring')&&pick(state,'lantern-notch'));
  assert.ok(!pick(state,'channel')&&!pick(state,'niche'));
  state.swampRegion.lights.lanterns.push('ring');
  const niche=sceneApproach(pick(state,'niche')), upper=sceneApproach(pick(state,'view-upper'));
  assert.ok(!walkPath(g,upper,niche)?.complete,'unrevealed steps reach the niche');
  route(sceneNav('swamp',state),upper,niche,'walk onto real revealed deck');
  state.swampRegion={boards:true,lights:{revealed:false,lanterns:[]}};
  assert.ok(!pick(state,'niche'),'the payout still needs this shift’s puzzle');
  assert.ok(swampBoards(state).length>swampBoards(e()).length);
  route(sceneNav('swamp',state),niche,upper,'do not strand the player after rollover');
});

test('The cabin is a continuous threshold with solid walls and separate work surfaces',()=>{
  const owned=e({house:true}), empty=e(), g=sceneNav('swamp',owned);
  const door=pick(owned,'house'), back=pick(owned,'exit');
  const a=sceneApproach(door), b=door.door;
  assert.ok(!inSwampHouse(a,owned)&&inSwampHouse(b,owned)&&!inSwampHouse(back.door,owned));
  assert.ok(!free(sceneNav('swamp',empty),b.x,b.y),'empty footprint provides a free room');
  const {y}=SWAMP_WORKS.house;
  assert.equal(b.x,SWAMP_HOUSE_DOOR_X);
  assert.ok(!free(g,b.x-110,y-20)&&!free(g,b.x+110,y-20)&&free(g,b.x,y-10));
  for(const key of ['brew','stock']){
    const {x,y}=SWAMP_WORKS[key];
    assert.ok(!free(g,x,y-17),key+' fixture has collision');
  }
  const points=hero=>sceneTargets('swamp',{free:{expansion:owned}},null,hero).map(p=>p.id);
  assert.ok(!points(a).includes('swamp-brew')&&points(b).includes('swamp-brew'));
  assert.ok(!points(a).includes('swamp-stock')&&points(b).includes('swamp-stock'));
  assert.ok(!points(b).includes('swamp-house'));
  let at=a;
  for(const to of [b,sceneApproach(pick(owned,'brew')),sceneApproach(pick(owned,'stock')),back.door]){
    route(g,at,to,'through the cabin');at=to;
  }
});

test('The camera continuously follows the hero over the deck and through the stilt-house door',()=>{
  const w=720, end=SWAMP_MAP.width-w;
  for(let x=0;x<=SWAMP_MAP.width;x++){
    for(const y of [445,1174,1600]){
      assert.equal(swampCameraX({x,y},w),Math.min(end,Math.max(0,x-w/2)),'Horizontal camera bent at '+[x,y]);
    }
  }
  const {y}=SWAMP_WORKS.house;
  for(const dy of [-40,0,50])assert.equal(swampCameraX({x:SWAMP_HOUSE_DOOR_X,y:y+dy},w),SWAMP_HOUSE_DOOR_X-w/2);
});
