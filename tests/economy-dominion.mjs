import test from 'node:test';
import assert from 'node:assert/strict';
import {reduce,replayLedger,initialState} from '../src/economy/state.js';
import {dominion,sealOf,regions,trialFor,phenomenon,season,garden,supply,contract} from '../src/economy/dominion.js';
import {verifyProgress} from '../src/economy-online/progressRules.js';
import road from './fixtures/economy-road-f74c7f9.json' with {type:'json'};

const home=()=>replayLedger({...road,history:road.history.slice(0,road.history.findIndex(a=>a.type==='EXPANSION_START')+1)});
const seal=(state,id,more={})=>reduce(state,{type:'SEAL',id,...more});
const step=result=>{assert.equal(result.ok,true,result.message);return result.state};
const play=(s,id,more)=>step(seal(s,id,more));
const mature=()=>{
  const s=replayLedger(road);
  s.free.expansion.scene=null;
  s.free.expansion.late.road.done=s.free.expansion.late.town.done=true;
  s.magic={fire:2,life:2,telekinesis:2,astral:2};
  s.coins=100000;
  s.inventory={resin:10,dust:14,potion:2,herb:3,forestroot:1,marshreed:1,frost:1,waterlily:1,rare:1,astraldust:1};
  Object.assign(s.free.upgrades,{mortar:true,dryer:true,hearth:true,bed:true});
  return s;
};

test('old saves keep the live cauldron, both solutions replay and trial is single use',()=>{
  assert.equal(seal(initialState(1),'bell',{spell:'fire'}).ok,false);
  for(const spell of ['fire','telekinesis']){
    const base=home();
    let s=play(base,'bell',{spell});
    assert.deepEqual(s.brewing,base.brewing);
    assert.deepEqual(s.inventory,base.inventory);
    assert.equal(seal(s,'bell',{spell}).ok,false);
    assert.equal(seal(s,'crate',{choice:'trial'}).ok,false);
    s=play(s,'barrel',{choice:'trial'});
    assert.equal(seal(s,'barrel',{choice:'trial'}).ok,false);
    s=play(s,'deed',{target:'0',step:'10'});
    assert.equal(seal(s,'deed',{target:'0',step:'10'}).ok,false);
    assert.deepEqual(replayLedger(s).seal,s.seal);
    const verified=verifyProgress({stored:null,request:{from:0,events:s.history},serverNow:s.now});
    assert.ok(verified.ok);assert.equal(verified.summary.dominion.authority,25);
    assert.deepEqual(verified.state.seal,s.seal);
  }
  assert.equal(seal(replayLedger(road),'bell',{spell:'fire'}).ok,false);
});

test('feather brew consumes a single sample, full bag keeps the bottle, crate takes it once',()=>{
  let s=play(home(),'bell',{spell:'fire'});
  s=step(reduce(s,{type:'COLLECT',orderId:s.brewing.orderId,now:Math.max(s.now,s.brewing.readyAt)}));
  s.inventory={herb:1};
  s=step(reduce(s,{type:'FREE_BREW',kind:'FEATHER'}));
  assert.equal(supply(s),false);assert.equal(s.inventory.herb,0);
  const collect={type:'COLLECT',orderId:s.brewing.orderId,now:s.brewing.readyAt};
  assert.equal(reduce({...s,inventory:{dust:50}},collect).ok,false);
  s=step(reduce(s,collect));
  assert.equal(s.inventory.feather,1);
  assert.equal(seal(s,'crate',{choice:'lift'}).ok,false);
  s=play(s,'crate',{choice:'elixir'});
  assert.equal(s.inventory.feather,0);
  assert.equal(seal(s,'sample').ok,false);
  s=play(s,'sample',{now:s.seal.rainAt});
  assert.equal(supply(s),true);
  assert.equal(seal(s,'sample').ok,false);
});

test('all 9 lands, trials, apprentices, orders and cauldron tiers are attainable',()=>{
  let s=play(mature(),'bell',{spell:'telekinesis'});
  s=play(s,'crate',{choice:'lift'});s=play(s,'barrel',{choice:'lift'});
  s=play(s,'shadow',{choice:'echo'});
  assert.equal(seal(s,'deed',{target:'8',step:'10'}).ok,false);
  for(const spell of Object.keys(s.magic))s=play(s,'study',{spell,step:'2'});
  for(const [i,r] of regions.entries()){
    const target=String(i);
    for(const n of [10,25,40,50])s=play(s,'deed',{target,step:String(n),spell:r[3]});
    assert.equal(seal(s,'collect',{target}).ok,false);
    s=play(s,'collect',{target,now:s.now+60000});
    s=play(s,'deed',{target,step:'65'});
    s=play(s,'collect',{target,now:s.now+900000});
    const trial={target,step:'80'};
    assert.equal(seal(s,'deed',{...trial,choice:String(1-trialFor(i)[3])}).ok,false);
    s=play(s,'deed',{...trial,choice:String(trialFor(i)[3])});
    assert.equal(s.seal.relics.length,i+1);
    if(!i){
      const coins=s.coins,pay=contract(s,0).pay;
      s=play(s,'order',{target,step:'0'});assert.equal(s.coins,coins+pay);
      assert.equal(seal(s,'order',{target,step:'0'}).ok,false);
    }
  }
  const d=dominion(s);
  assert.deepEqual([d.pts,d.title,d.students],[900,'Магическая империя',9]);
  for(let n=0;n<10;n++)s=play(s,'art',{step:String(n)});
  s=play(s,'spec',{choice:'Мастерство'});
  for(const spell of Object.keys(s.magic))for(const n of ['3','4'])s=play(s,'study',{spell,step:n});
  assert.equal(dominion(s).research,12);
  s=play(s,'invoke',{spell:'telekinesis',step:'0',now:s.now+900000});
  assert.equal(seal(s,'invoke',{spell:'telekinesis',step:'0'}).ok,false);
  s=play(s,'invoke',{spell:'astral',step:'0',choice:'1'});
  const event={spell:phenomenon(s).facts[2],step:'0'};
  s=play(s,'event',event);
  assert.equal(seal(s,'event',event).ok,false);
});

test('only a better reproducible weekly score is stored',()=>{
  let s=home();
  for(let i=0;i<4;i++){
    const week=season(s.now),step=String(week),choice='ab'+(week%3+1)%3;
    assert.equal(garden(s.now,choice).score,997);
    assert.equal(garden(s.now,'aaa'.repeat(6)),null);
    assert.equal(seal(s,'garden',{step,choice:'999'}).ok,false);
    s=play(s,'garden',{step,choice:'012'});assert.equal(sealOf(s).best,797);
    s=play(s,'garden',{step,choice});assert.equal(sealOf(s).best,997);
    assert.equal(seal(s,'garden',{step,choice}).ok,false);
    assert.equal(seal(s,'garden',{step,choice,now:s.now+604800000}).ok,false);
    s={...s,now:s.now+604800000};
  }
});
