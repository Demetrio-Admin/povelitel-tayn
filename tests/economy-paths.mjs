import test from 'node:test';
import assert from 'node:assert/strict';
import {firstBed} from '../tools/economy/first-bed.mjs';
import {reduce,replayLedger} from '../src/economy/state.js';
import {freeTrial} from '../src/economy/freeEconomy.js';
import {localTask,nectarPath,swarmJob,yardWork} from '../src/economy/dominion.js';
import {verifyProgress} from '../src/economy-online/progressRules.js';

function run(){
  let s=firstBed(undefined,true);
  function act(type,args={},ok=true,now=s.now+100){
    const r=reduce(s,{type,...args,now});
    assert.equal(r.ok,ok,type+' '+JSON.stringify(args)+' '+r.message);
    if(ok)s=r.state;
  }
  function seal(id,props,ok=true,now){act('SEAL',{id,...props},ok,now);}
  function check(){
    const result=verifyProgress({stored:null,request:{from:0,events:s.history},serverNow:s.now});
    assert.ok(result.ok,JSON.stringify(result.error));
    for(const state of [result.state,replayLedger(s)]){
      assert.deepEqual(state.seal,s.seal);
      assert.equal(state.coins,s.coins);
      assert.deepEqual(state.inventory,s.inventory);
    }
  }
  return {act,seal,check,get s(){return s;}};
}
const lamp={target:'spark',spell:'telekinesis',step:'0',choice:'lamp'};
const thaw={target:'bloom',spell:'fire',step:'0',choice:'thaw'};
const herbs={target:'herbs',item:'herb',step:'0'};

test('Spark is a choice. It cannot be claimed twice, even after the timer resets',()=>{
  const t=run();
  assert.equal(t.s.coins,20);
  t.seal('errand',{...lamp,spell:'fire'},false);
  t.seal('errand',lamp);
  assert.equal(t.s.coins,42);
  t.seal('errand',{...lamp,choice:'resin'},false);
  const due=yardWork(t.s).spark.until;
  t.seal('errand',{...lamp,step:String(due)},false,due-1);
  t.seal('errand',lamp,false,due);
  t.seal('errand',{...lamp,step:String(due),choice:'resin'},true,due);
  assert.equal(t.s.coins,51);assert.equal(t.s.inventory.resin,1);
  t.act('FREE_BUY',{id:'sickle'});
  assert.equal(t.s.coins,6);
  t.check();
  const old=firstBed();
  assert.equal(reduce(old,{type:'SEAL',id:'errand',...lamp,now:old.now+1}).ok,false);
});

test('Veda spends two real herbs. A half-finished order survives a detour',()=>{
  const t=run();
  t.act('FREE_ACCEPT',{orderId:'job-story-agafya'});
  t.seal('errand',herbs,false);
  t.act('GATHER',{id:'herb3'});t.act('GATHER',{id:'herb4'});
  t.seal('errand',herbs);
  assert.equal(t.s.coins,38);assert.equal(t.s.inventory.herb,0);
  t.seal('errand',thaw);
  t.act('FREE_BUY',{id:'hearth'});
  assert.equal(t.s.coins,17);assert.ok(t.s.free.upgrades.hearth);
  assert.ok(t.s.free.accepted.includes('job-story-agafya'));
  t.check();
});

function firstSale(){
  const t=run(),orderId='job-story-agafya';
  t.act('FREE_ACCEPT',{orderId});
  for(const id of ['herb4','herb3','mushroom3','mushroom2'])t.act('GATHER',{id});
  t.act('FREE_BREW',{kind:'P'});
  t.act('COLLECT',{orderId:t.s.brewing.orderId},true,t.s.brewing.readyAt);
  t.act('FREE_SELL',{orderId,target:'gardener'});
  return t;
}

for(const spell of ['fire','telekinesis'])test(spell+' II can replace the garden and raises the reward',()=>{
  const t=firstSale();
  for(let i=0;i<3;i++){
    const choice=freeTrial(t.s,spell).choices.find(a=>!a.id.startsWith('miss-')).id;
    t.act('FREE_TRIAL',{spell,choice});
  }
  t.act('FREE_BUY',{id:spell==='fire'?'fire':'tk'});
  assert.equal(t.s.coins,0);
  assert.ok(!t.s.bed);
  t.seal('bell',{spell:'fire'});t.seal('barrel',{choice:'trial'});t.seal('deed',{step:'10',target:'0'});
  assert.equal(swarmJob(t.s).fee,20);
  t.seal('swarm',{spell:'fire'});t.seal('swarm',{spell:'telekinesis'});
  t.seal('errand',spell==='fire'?thaw:lamp);
  assert.equal(t.s.coins,spell==='fire'?40:48);
  t.seal('deed',{step:'25',target:'0'});
  assert.equal(t.s.seal.bonds[0],40);
  t.check();
});

test('Bee rescue and first honey leave a funding gap. The next income source is optional',()=>{
  const t=firstSale();
  t.act('PLACE',{valid:true,position:{x:1050,y:4714}});
  const deed=(step,spell)=>t.seal('deed',{step:String(step),target:'0',spell});
  t.seal('bell',{spell:'fire'});t.seal('barrel',{choice:'trial'});deed(10);
  assert.equal(swarmJob(t.s).fee,20);
  t.seal('swarm',{spell:'fire'});t.seal('swarm',{spell:'telekinesis'});
  assert.equal(t.s.coins,40);
  deed(25);
  assert.ok(localTask(t.s,0).reason);
  t.seal('errand',lamp);
  assert.equal(t.s.coins,32);
  t.seal('deed',{step:'40',target:'0'},false);
  t.seal('errand',thaw);
  assert.equal(t.s.coins,46);
  deed(40);deed(50,'fire');
  t.seal('nectar',{step:'65',choice:nectarPath(t.s)});t.seal('collect',{target:'0'});
  t.seal('wax-sale');
  assert.equal(t.s.coins,33);
  assert.ok(localTask(t.s,0).reason);
  t.seal('wax-sale',{},false);
  const due=yardWork(t.s).spark.until;
  t.seal('errand',{...lamp,step:String(due)},true,due);
  t.seal('errand',{...thaw,step:String(yardWork(t.s).bloom.until)});
  deed(65);
  assert.equal(t.s.coins,9);t.check();
});
