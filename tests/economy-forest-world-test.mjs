import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FOREST_CLEARING, FOREST_WORKS, FOREST_HOUSE_DOOR_X, forestCameraX, forestTargets, inForestHouse} from '../src/economy/forestWorld.js';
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

test('The west clearing is one physical branch that only opens with the oak; the swamp is still to its east',()=>{
  const e=phase(), pending={forest:{...e.forest,restored:false,done:false}};
  const before=sceneNav('forest',pending);
  assert.equal(before.x,0);
  assert.equal(forestTargets(pending).length,0);
  assert.ok(!walkPath(before,spawn,{x:-181,y:447})?.complete);
  const g=sceneNav('forest',e), gate=forestTargets(e).find(p=>p.id==='forest-clearing');
  assert.equal(g.x,FOREST_CLEARING.x);
  const junction={x:0,y:390};
  assert.ok(free(g,junction.x,junction.y));
  assert.ok(!free(g,0,615)&&!free(g,0,204),'other edges remain protected');
  route(g,spawn,sceneApproach(gate),'Old oak branch');
  const crossing=route(g,sceneApproach(gate),gate.door,'West path');
  assert.ok(crossing.some(p=>p.x<=-100 && p.y>350));
  route(g,gate.door,sceneApproach(controls['passage-swamp']),'Swamp arch');
  route(g,controls['passage-swamp'].landing,gate.door,'Swamp return');
  route(g,gate.door,sceneApproach(exit),'Village return');
  for(const p of SCENE_RESOURCES.forest)route(g,spawn,sceneApproach(p),p.id+' old forest resource');
  assert.equal(sceneHit(forestTargets(e),gate,.5)?.id,gate.id);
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
    assert.ok(!free(g,-242,919),'spring water is not a footpath');
    assert.ok(!free(g,-432,695),'stall foot');
    assert.ok(!free(g,-710,913),'planting surface');
    assert.ok(!free(g,-636,698),'caretaker stays on the terrain');
    assert.equal(forestTargets(e).some(p=>p.id==='forest-plot2'),!!(owned.plot2||owned.gemplot2));
  }
});

test('Inside the cottage the shelving and the cauldron are separate fixtures, with a walk-in and walk-out route',()=>{
  const e=phase({house:true}),g=sceneNav('forest',e),{house,brew,stock}=FOREST_WORKS;
  const targets=forestTargets(e), door=targets.find(p=>p.id==='forest-house'), out=targets.find(p=>p.id==='forest-exit');
  const a=sceneApproach(door), b=door.door;
  assert.ok(!inForestHouse(a,e)&&inForestHouse(b,e)&&!inForestHouse(out.door,e));
  assert.ok(!inForestHouse({x:house.x,y:410},e));
  assert.ok(!inForestHouse({x:house.x+154,y:530},e));
  assert.ok(!free(sceneNav('forest',phase()),b.x,b.y),'unbuilt cabin has no invisible floor');
  assert.ok(!free(g,house.x-113,556) && !free(g,house.x+113,556)&&free(g,FOREST_HOUSE_DOOR_X,563));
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

test('Old framing stays still at the oak and eases onto familiar scale through the opening, without a house pan',()=>{
  assert.equal(forestCameraX(285,720,720),0);
  assert.equal(forestCameraX(569,720,720),0);
  for(let x=720;x>-1080;x--){
    const n=forestCameraX(x,720,720), next=forestCameraX(x-1,720,720);
    assert.ok(n>=next&&n-next<3.01,'camera jumps at '+x);
  }
  for(let x=-716;x<0;x+=5)assert.equal(forestCameraX(x,720,720),x-360);
});
