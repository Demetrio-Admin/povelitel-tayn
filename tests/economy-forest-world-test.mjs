import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FOREST_MAP, FOREST_WORKS, FOREST_HOUSE_DOOR_X, forestCameraX, forestTargets, inForestHouse, inForestClearing} from '../src/economy/forestWorld.js';
import {SCENE_LAYOUT, SCENE_RESOURCES, sceneApproach, sceneNav, sceneHit, sceneTargets, sceneWithinReach} from '../src/economy/expansionWorld.js';
import {walkPath, clearSegment} from '../src/economy/world.js';

const {spawn, controls, exit}=SCENE_LAYOUT.forest;
const phase=(owned={},regional={})=>({
  forest:{restored:true,done:true,bramble:true,stones:true,veresk:true,trace:true},
  forestRegion:{owned,...regional},
});
const free=(g,x,y)=>{
  const i=Math.round((x-g.x)/g.cell),j=Math.round((y-g.y)/g.cell);
  return i>=0&&i<g.cols&&j>=0&&j<g.rows&&!g.blocked[j*g.cols+i];
};
const route=(g,a,b,label='')=>{
  assert.ok(free(g,a.x,a.y),label+' blocked origin '+JSON.stringify(a));
  const walk=walkPath(g,a,b);
  assert.ok(walk?.complete,label+' unreachable at '+JSON.stringify(b));
  for(const p of walk.points){
    assert.ok(clearSegment(a,p,(x,y)=>free(g,x,y)),label+' crossed a real solid');
    a=p;
  }
  assert.deepEqual(a,b);
  return walk.points;
};
const names=(e,hero)=>sceneTargets('forest',{free:{expansion:e}},null,hero).map(p=>p.id);

test('Restoring the oak unlocks west meadow work and removes the roots from the east arch',()=>{
  const e=phase(), pending={forest:{...e.forest,restored:false,done:false}};
  const before=sceneNav('forest',pending),g=sceneNav('forest',e);
  const post=forestTargets(e).find(p=>p.id==='forest-clearing');
  const west=sceneApproach(forestTargets(e).find(p=>p.id==='forest-caretaker'));
  const arch=controls['passage-swamp'];
  assert.equal(forestTargets(pending).length,0);
  assert.ok(!inForestClearing(west,pending),'Work was offered in the dormant meadow');
  route(before,spawn,west,'No invisible wall across bare grass');
  assert.ok(!walkPath(before,spawn,sceneApproach(arch))?.complete,'Unrestored arch is accessible');
  assert.deepEqual([before.x,before.y,before.cols,before.rows],[g.x,g.y,g.cols,g.rows],'Restoring the oak resized the world');
  assert.ok(!post.door,'The fingerpost must not teleport the hero');
  assert.ok(!inForestClearing(spawn,e)&&inForestClearing(west,e));
  assert.ok(west.x<post.x&&post.x<controls['tree-heart'].x&&controls['tree-heart'].x<arch.x);
  route(g,spawn,sceneApproach(post),'Forest fork');
  route(g,sceneApproach(post),west,'West meadow');
  route(g,west,sceneApproach(arch),'Swamp arch');
  route(g,arch.landing,west,'Swamp return');
  route(g,west,sceneApproach(exit),'Village return');
  for(const p of SCENE_RESOURCES.forest)route(g,spawn,sceneApproach(p),p.id+' old forest resource');
  assert.equal(sceneHit(forestTargets(e),post,.5)?.id,post.id);
});

test('The fawn, stone drop and old oak use physical ground from the first visit',()=>{
  const f={trace:true}, e={forest:f};
  const animals=sceneNav('forest',e);
  const stone=controls['tree-stones'],deer=controls.fawn;
  assert.ok(!free(animals,deer.x,deer.y+20)&&!free(animals,stone.x,stone.y),'Fawn or boulder is not solid');
  route(animals,spawn,sceneApproach(deer),'Rescue Veresk');
  f.veresk=true;
  const before=sceneNav('forest',e);
  route(before,sceneApproach(deer),sceneApproach(stone),'Clear the stones');
  f.stones=true;
  const moved=sceneNav('forest',e);
  assert.ok(!free(moved,stone.drop.x,stone.drop.y),'No collision after moving the boulder');
  route(moved,sceneApproach(stone),sceneApproach(controls['tree-bramble']),'Reach the thorns');
  f.bramble=true;
  const ready=sceneNav('forest',e);
  route(ready,sceneApproach(controls['tree-bramble']),sceneApproach(controls['tree-roots']),'Free roots');
  route(ready,sceneApproach(controls['tree-roots']),sceneApproach(controls['tree-heart']),'Restore oak');
});

test('Building lots, roots and the sluice have distinct reachable feet without walking through a pond or the house',()=>{
  for(const owned of [{},{house:true,stall:true,plot:true,plot2:true},{house:true,plot:true,gemplot2:true,gemhearth:true,gemshelf:true}]){
    const e=phase(owned,{irrigation:'seen',seeds:'seen'}),g=sceneNav('forest',e);
    for(const stage of ['seen','roots','lifted','private','paid']){
      e.forestRegion.irrigation=stage;
      const points=forestTargets(e);
      assert.equal(points.some(p=>p.id==='forest-roots'),stage==='seen');
      assert.equal(points.some(p=>p.id==='forest-lever'),stage==='roots');
      assert.equal(points.filter(p=>p.id.startsWith('forest-seed-')).length,3);
      for(const p of points){
        const to=sceneApproach(p);
        assert.ok(sceneWithinReach(to,p),p.id+' approach can act');
        assert.equal(sceneHit(points,p,.5)?.id,p.id,p.id+' separated target');
        route(g,spawn,to,p.id);
        if(p.door)route(g,to,p.door,p.id+' threshold');
      }
    }
    for(const id of ['irrigation','stall','plot','caretaker','contracts','roots']){
      const {x,y}=FOREST_WORKS[id];
      assert.ok(!free(g,x,y-18),id+' footprint is walkable');
    }
    for(const [x,y] of [[2100,810],[1810,1310],[1100,1595],[200,1270],[2735,812]])
      assert.ok(!free(g,x,y),'Walked onto the painted oak, boulders, log or stream at '+[x,y]);
    assert.equal(forestTargets(e).some(p=>p.id==='forest-plot2'),!!(owned.plot2||owned.gemplot2));
  }
});

test('Inside the cottage the shelving and the cauldron are separate fixtures, with a walk-in and walk-out route',()=>{
  const e=phase({house:true}),g=sceneNav('forest',e),{house,brew,stock}=FOREST_WORKS;
  const targets=forestTargets(e), door=targets.find(p=>p.id==='forest-house'), out=targets.find(p=>p.id==='forest-exit');
  const a=sceneApproach(door), b=door.door;
  assert.ok(!inForestHouse(a,e)&&inForestHouse(b,e)&&!inForestHouse(out.door,e));
  assert.ok(!inForestHouse({x:house.x,y:house.y-160},e));
  assert.ok(!inForestHouse({x:house.x+154,y:house.y-40},e));
  assert.ok(!free(sceneNav('forest',phase()),b.x,b.y),'unbuilt cabin has no invisible floor');
  assert.ok(!free(g,house.x-113,house.y-14)&&!free(g,house.x+113,house.y-14)&&free(g,FOREST_HOUSE_DOOR_X,house.y-7));
  assert.ok(!free(g,brew.x,brew.y-5) && !free(g,stock.x,stock.y-5));
  assert.ok(!names(e,a).includes('forest-stock')&&names(e,b).includes('forest-stock'));
  assert.ok(!names(e,a).includes('forest-exit')&&names(e,b).includes('forest-exit'));
  assert.ok(!names(e,b).includes('forest-house'));
  let at=a;
  for(const to of [b,sceneApproach(targets.find(p=>p.id==='forest-brew')),
    sceneApproach(targets.find(p=>p.id==='forest-stock')),out.door]){
    route(g,at,to,'through the cottage');at=to;
  }
});

test('The forest camera follows both sides of the oak at starter scale, clamping only at the edges',()=>{
  const w=720, end=FOREST_MAP.width-w;
  for(let x=0;x<=FOREST_MAP.width;x++){
    const current=forestCameraX(x,w);
    assert.equal(current,Math.min(end,Math.max(0,x-w/2)),'Horizontal camera bent at '+x);
  }
  assert.equal(forestCameraX(FOREST_HOUSE_DOOR_X,w),FOREST_HOUSE_DOOR_X-w/2);
});
