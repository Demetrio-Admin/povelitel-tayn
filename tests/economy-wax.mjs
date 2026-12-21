import test from 'node:test';
import assert from 'node:assert/strict';
import {firstBed} from '../tools/economy/first-bed.mjs';
import {reduce,replayLedger} from '../src/economy/state.js';
import {nectarPath,production,localTask,swarmJob} from '../src/economy/dominion.js';
import {apiaryStep} from '../src/economy/apiaryStory.js';
import {verifyProgress} from '../src/economy-online/progressRules.js';

function setup(){
  let s=firstBed();
  function act(id,extra={},success=true){
    const r=reduce(s,{type:'SEAL',id,now:s.now+50,...extra});
    assert.equal(r.ok,success,id+' '+r.message);
    if(success)s=r.state;
    assert.deepEqual(replayLedger(s).seal,s.seal);
  }
  function deed(step,params={},ok=true){act('deed',{step:String(step),target:'0',...params},ok);}
  act('swarm',{spell:'fire'},false);
  act('bell',{spell:'fire'});act('barrel',{choice:'trial'});deed(10);
  return {act,deed,get s(){return s;}};
}

test('A 20-coin garden can fund its hive once, without bypassing the two purchases',()=>{
  const t=setup(),{act,deed}=t;
  assert.equal(apiaryStep(t.s).apiary,'swarm');
  assert.equal(swarmJob({...t.s,coins:75,inventory:{...t.s.inventory,resin:1}}),null);
  deed(25,{},false);
  act('swarm',{spell:'telekinesis'},false);act('swarm',{spell:'fire'});
  assert.equal(apiaryStep(t.s).apiary,'lid');
  act('swarm',{spell:'fire'},false);act('swarm',{spell:'telekinesis'});
  assert.equal(t.s.coins,95);assert.equal(t.s.inventory.resin,1);
  act('swarm',{spell:'telekinesis'},false);
  deed(25);act('swarm',{spell:'fire'},false);deed(40);
  assert.equal(t.s.coins,20);assert.equal(t.s.inventory.resin,0);
});

function oven(){
  const t=setup();
  t.act('swarm',{spell:'fire'});t.act('swarm',{spell:'telekinesis'});
  t.deed(25);t.deed(40);t.deed(50,{spell:'fire'});
  return t;
}

test('Wrong paths and replayed actions cannot advance production or duplicate payment',()=>{
  const t=oven(),{act,deed}=t,collect={target:'0'};
  const flight={step:'65',choice:nectarPath(t.s)};
  act('collect',collect,false);act('wax-sale',{},false);
  act('nectar',{...flight,choice:'222'},false);act('nectar',flight);
  act('collect',collect);act('nectar',flight,false);act('wax-sale');
  assert.equal(t.s.coins,80);assert.equal(t.s.seal.stock[0],0);
  act('wax-sale',{},false);act('wax-read',{},false);
  assert.equal(localTask(t.s,0).reason,'');deed(65);
  const lesson={step:'80',choice:nectarPath(t.s)};
  act('nectar',flight,false);act('nectar',lesson);act('collect',collect);
  act('nectar',lesson,false);act('wax-sale',{},false);
  deed(80,{choice:'1'},false);assert.equal(t.s.seal.stock[0],2);
  deed(80,{choice:'0'});act('wax-read');act('wax-read',{},false);
  assert.equal(apiaryStep(t.s),null);
  assert.deepEqual(t.s.seal.relics,[0]);assert.equal(t.s.coins,20);
  assert.ok(verifyProgress({stored:null,request:{from:0,events:t.s.history},serverNow:t.s.now}).ok);
});

test('Idle honey production and original apprentice purchase remain available',()=>{
  const t=oven();
  assert.ok(production(t.s,0).pending>0);
  t.act('collect',{target:'0',now:t.s.seal.ready[0]});
  assert.equal(t.s.seal.stock[0],1);
  const rich={...t.s,coins:70};
  const old=reduce(rich,{type:'SEAL',id:'deed',target:'0',step:'65'});
  assert.ok(old.ok);assert.equal(apiaryStep(old.state),null);
  assert.equal(old.state.seal.stock[0],1);
});
