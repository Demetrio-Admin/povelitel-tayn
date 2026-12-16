import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SCENE_LAYOUT, SCENE_RESOURCES, sceneNav, sceneHit, sceneTargets, sceneApproach, sceneWithinReach} from '../src/economy/expansionWorld.js';
import {SWAMP_WORKS, SWAMP_EXTENSION, swampTargets, swampBoards, swampCameraX, inSwampHouse} from '../src/economy/swampWorld.js';
import {walkPath, clearSegment} from '../src/economy/world.js';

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

test('Only the low causeway grows after owl rescue; the original forest exit, resources, and upper ruins stay wired',()=>{
  const old=e(), cur=e();
  old.swamp.owl=false;
  const before=sceneNav('swamp',old), after=sceneNav('swamp',cur);
  assert.equal(swampTargets(old).length,0);
  assert.equal((before.cols-1)*before.cell,SWAMP_EXTENSION.x);
  assert.equal((after.cols-1)*after.cell,SWAMP_EXTENSION.x+SWAMP_EXTENSION.width);
  for(let y=228;y<=790;y+=6)for(let x=0;x<=720;x+=6)
    assert.equal(free(after,x,y),free(before,x,y),'old upper terrain drift at '+x+','+y);
  const entry=pick(cur,'outpost'), back=pick(cur,'trail');
  route(after,spawn,sceneApproach(entry),'herbalist bank');
  const deck=route(after,sceneApproach(entry),entry.door,'new boards');
  assert.ok(deck.points.some(p=>p.x>720));
  route(after,entry.door,sceneApproach(back),'return position');
  route(after,sceneApproach(back),back.door,'return over causeway');
  route(after,back.door,sceneApproach(exit),'forest path');
  for(const p of [...Object.values(controls),...SCENE_RESOURCES.swamp])
    route(after,back.door,sceneApproach(p),p.id+' old content');
  for(const [x,y] of [[455,890],[688,1026],[783,728],[763,1073],[1025,1208],[1690,661],[1502,292]])
    assert.ok(!free(after,x,y),'water is walkable at '+x+','+y);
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
  assert.ok(!free(g,b.x-110,625)&&!free(g,b.x+110,625)&&free(g,b.x,641));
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

test('The horizontal camera keeps old ruins fixed and follows a real, continuous crossing at original scale',()=>{
  for(let x=20;x<720;x+=5)assert.equal(swampCameraX({x,y:430},720,720),0);
  for(let x=241;x<1700;x++){
    const u=swampCameraX({x,y:925},720,720),v=swampCameraX({x:x+1,y:925},720,720);
    assert.ok(v>=u&&v-u<3.2,'camera jerks at '+x);
  }
  assert.equal(swampCameraX({x:1055,y:651},720,720),695);
  assert.equal(swampCameraX({x:1055,y:609},720,720),695);
});
