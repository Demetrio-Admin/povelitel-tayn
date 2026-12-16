import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { LATE_LAYOUT, latePlan, lateTargets } from '../src/economy/lateWorld.js';
import { navigation, approach, start, tradeSites } from '../src/economy/worldData.js';
import { sceneApproach, sceneNav, sceneHit, createSceneHand, updateSceneHand, finishSceneHand } from '../src/economy/expansionWorld.js';
import { walkPath } from '../src/economy/world.js';
import { floodFrom } from '../src/world/walk.js';

const occupied = (nav, x, y) => !!nav.blocked[Math.round((x-nav.x)/nav.cell)+Math.round((y-nav.y)/nav.cell)*nav.cols];

test('The river blocks both crossings; restoring roots opens only the walkable deck', () => {
  const { spawn, controls } = LATE_LAYOUT.road;
  const before = sceneNav('road', {late:{road:{}}});
  const after = sceneNav('road', {late:{road:{roots:true}}});
  for (const id of ['innkeeper','bridge-roots','coachman','scene-exit']) {
    assert.ok(walkPath(before,spawn,sceneApproach(controls[id]))?.complete,id);
  }
  const bank=sceneApproach(controls['bridge-roots']), far=sceneApproach(controls['wheel-track']);
  assert.ok(!walkPath(before,bank,far)?.complete);
  assert.ok(walkPath(after,bank,far)?.complete);
  assert.ok(occupied(before,695,2180));
  assert.ok(!occupied(after,695,2180));
  for (const x of [638, 750, 1940, 2570]) assert.ok(occupied(after,x,2180), 'bank/ruin '+x);
});

test('All three districts stay physically connected as people, carts and counters move', () => {
  const dims={road:[3600,4200],station:[3400,4000],town:[3800,4400]};
  for(const [id,pair] of Object.entries(dims)){
    const plan=latePlan(id), {spawn,width,height}=plan;
    assert.deepEqual([width,height], pair);
    for(const phase of [0,1,2,3,4]){
      const e={late:{
        road:{roots:true,track:phase>0,lit:phase>=2},
        station:{stopped:phase>0,kryazh:phase>=2,done:phase>=3},
        town:{stall:phase>0,cart:phase>=2,lantern:phase>=3,done:phase>=4,trill:phase>=4}
      }};
      const nav=sceneNav(id,e), flood=floodFrom(nav,spawn.x,spawn.y);
      assert.ok(flood.reduce((s,n)=>s+n,0)/flood.length>.30,id+' exterior must have usable ground');
      const visible=lateTargets(id,e);
      for(const p of visible){
        const label=id+'/'+phase+'/'+p.id;
        const {x,y}=sceneApproach(p);
        assert.ok(flood[Math.round(x/nav.cell)+Math.round(y/nav.cell)*nav.cols], label);
        assert.equal(sceneHit(visible,p,.5)?.id,p.id,label+' touch');
        if(p.actor)assert.ok(occupied(nav,p.x,p.y+46),label+' feet');
      }
      if(id==='road'){
        assert.equal(visible.some(p=>p.id==='driver'),phase===2);
        assert.equal(visible.some(p=>p.id==='innkeeper'),phase<3);
        assert.equal(occupied(nav,3215,775),phase===2,'return wagon');
      }
      if(id==='station')assert.deepEqual(visible.filter(p=>p.actor==='npc-mechanic').map(p=>p.id),[phase?'workshop':'keeper']);
      if(id==='town')for(const p of Object.values(plan.controls).filter(p=>p.drop)){
        const moved=e.late.town[p.id.slice(5)], spot=moved?p.drop:p;
        assert.ok(occupied(nav,spot.x,spot.y+20),p.id+' moved footprint');
        assert.equal(visible.includes(p),!moved);
      }
      if(phase===0)for(const p of plan.props){
        if(p.x<12 || p.x>width-12 || p.y<24 || p.y>height-12) continue;
        if(p.trunk || ['inn','waystone','warehouse','pump','valve','shelf','cliff','mechanicTable',
            'apothecary','bakery','fountain','house','council','fair-stall'].includes(p.k))
          assert.ok(occupied(nav,p.x,p.y-17),id+' solid '+p.k+' '+p.x+','+p.y);
      }
    }
  }
});

test('A tap cannot substitute for tracing the vanished trail or moving a market object', () => {
  const p=LATE_LAYOUT.road.controls['wheel-track'];
  assert.equal(finishSceneHand(createSceneHand(p,p,10),p.trace.at(-1),1400),null);
  const h=createSceneHand(p,p,10);
  for(const k of p.trace.slice(1))updateSceneHand(h,k);
  assert.equal(finishSceneHand(h,p.trace.at(-1),1400),'astral');
  for(const item of Object.values(LATE_LAYOUT.town.controls).filter(p=>p.drop)){
    assert.equal(finishSceneHand(createSceneHand(item,item,10),item,60),null);
    assert.equal(finishSceneHand(createSceneHand(item,item,10),item.drop,720),'place');
  }
});

test('A real owl-era homestead still has access to every new building at full expansion', () => {
  const s=JSON.parse(readFileSync(new URL('./fixtures/economy-owl-7d7a535.json', import.meta.url)));
  assert.deepEqual(tradeSites(s).map(p=>p.id),['late-shop']);
  s.free.expansion.trade={opened:true,owned:{log:true,still:true,annex:true,pollinators:true}};
  const nav=navigation(s.bed,s), sites=tradeSites(s);
  assert.equal(sites.length,5);
  for(const p of sites){
    assert.ok(occupied(nav,p.x,p.y-10),p.id+' footprint');
    assert.ok(walkPath(nav,start,approach(p))?.complete,p.id+' approach');
    assert.ok(walkPath(nav,approach(p),start)?.complete,p.id+' back');
  }
});
