import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ROAD_WORKS, inRoadHouse, latePlan, lateTargets, regionalTargets} from '../src/economy/lateWorld.js';
import {sceneApproach, sceneNav, sceneHit, sceneTargets, sceneWithinReach} from '../src/economy/expansionWorld.js';
import {clearSegment, walkPath} from '../src/economy/world.js';
import {distToWater, distToRoad} from '../src/world/terrain.js';
import {floodFrom} from '../src/world/walk.js';

const tract=latePlan('road');
const openRoad=(owned={})=>({
  late:{road:{done:true,roots:true,lit:true,track:true},station:{done:true}},regional:{owned},
});
const at=(g,x,y)=>Math.round((x-g.x)/g.cell)+Math.round((y-g.y)/g.cell)*g.cols;
const controls=(e,hero)=>sceneTargets('road',{free:{expansion:e}},null,hero).map(p=>p.id);

test('The restored road starts with an accessible board, a wagon and unbuilt sites, not a free workshop',()=>{
  assert.deepEqual(regionalTargets({late:{road:{lit:true}}}),[]);
  const e=openRoad();
  assert.deepEqual(regionalTargets(e).map(p=>p.id).sort(),[
    'reg-caravan','reg-contracts','reg-host','reg-house','reg-plot','reg-stall',
  ]);
  assert.ok(!regionalTargets(e).find(p=>p.id==='reg-house').door);
  for(const key of ['plot','house','stall']){
    const p=ROAD_WORKS[key];
    for(const dx of [-.45,0,.45]) for(const dy of [0,.16,.34]){
      const x=p.x+p.w*dx,y=p.y-p.h*dy;
      assert.ok(distToRoad(tract.terrain,x,y)>10,key+' encroaches on a lane');
      assert.ok(distToWater(tract.terrain,x,y)>15,key+' encroaches on water');
    }
  }
});

test('Nastasia can be visited again after accompanying Ulyana at the fair',()=>{
  const e=openRoad();
  const hosts=()=>lateTargets('road',e).filter(p=>p.actor==='npc-innkeeper').map(p=>p.id);
  assert.deepEqual(hosts(),['reg-host']);
  e.scene='town';
  assert.deepEqual(hosts(),[]);
  e.late.town={driver:true,lantern:true};
  e.scene='road';
  assert.deepEqual(hosts(),[]);
  const occupied=()=>{const g=sceneNav('town',e);return !!g.blocked[at(g,1668,2813)];};
  assert.ok(occupied());
  e.late.town.done=true;
  assert.ok(!occupied(),'the vacated position at the fair must no longer block a path');
  assert.deepEqual(hosts(),['reg-host']);
});

test('The old quest, event, workshop and exits keep free, distinct touch and approach points',()=>{
  for(const owned of [{},{plot:true},{house:true,stall:true,plot:true,glass:true,rack:true}]){
    const e=openRoad(owned),g=sceneNav('road',e);
    const access=floodFrom(g,tract.spawn.x,tract.spawn.y);
    for(const progress of [{caravan:'seen'},{caravan:'city'},{caravan:'inn',rain:'raised'},{rain:'done'}]){
      Object.assign(e.regional,progress);
      const places=lateTargets('road',e);
      assert.equal(places.some(p=>p.id==='reg-rain'),e.regional.caravan!=='seen'&&e.regional.rain!=='done');
      for(const p of places){
        const a=sceneApproach(p);
        assert.ok(access[at(g,a.x,a.y)],p.id+' blocked');
        assert.ok(sceneWithinReach(a,p),p.id+' unusable');
        assert.equal(sceneHit(places,p,.5)?.id,p.id,p.id+' overlaps another target');
      }
    }
    for(const key of ['contracts','stall','plot','caravan','rain']){
      const p=ROAD_WORKS[key];
      assert.ok(g.blocked[at(g,p.x,p.y-22)],'can walk through '+key);
    }
  }
});

test('The road cabin opens only at its threshold and has real working space inside',()=>{
  const e=openRoad({house:true}),g=sceneNav('road',e);
  const door=regionalTargets(e).find(p=>p.id==='reg-house');
  const exit=regionalTargets(e).find(p=>p.id==='reg-exit');
  const free=(x,y)=>!g.blocked[at(g,x,y)];
  assert.ok(sceneNav('road',openRoad()).blocked[at(g,door.door.x,door.door.y)],'unbuilt footprint');
  assert.ok(!inRoadHouse({x:1390,y:3418},e),'looking through rear wall');
  assert.ok(!inRoadHouse({x:1110,y:3590},e),'looking through side wall');
  assert.ok(inRoadHouse(door.door,e)&&!inRoadHouse(exit.door,e));
  assert.ok(!free(1250,3672)&&!free(1530,3672)&&free(1390,3672),'door posts and walkway');
  assert.ok(!free(1240,3519)&&!free(1540,3519),'cauldron and stock chest');
  for(const point of ['reg-brew','reg-stock','reg-exit']){
    assert.ok(!controls(e,exit.door).includes(point),'cannot tap through the roof');
    assert.ok(controls(e,door.door).includes(point),'missing indoor action '+point);
  }
  assert.ok(!controls(e,door.door).includes('reg-house'),'exterior overlaps a workstation');
  let from=sceneApproach(door);
  for(const goal of [door.door,...regionalTargets(e).filter(p=>p.indoor).map(sceneApproach),exit.door]){
    const route=walkPath(g,from,goal);
    assert.ok(route?.complete,JSON.stringify(goal));
    for(const to of route.points){
      assert.ok(clearSegment(from,to,free),'walk crosses a wall');
      from=to;
    }
    assert.deepEqual(from,goal);
  }
});
