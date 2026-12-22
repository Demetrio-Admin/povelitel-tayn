import test from 'node:test';
import assert from 'node:assert/strict';
import {initMotion, motionOff, setMotion, motionOptions} from '../src/economy/motion.js';

test('motion defaults on even on reduced-motion phones and persists explicit choices', () => {
  let change;
  const system = {matches:true, addEventListener(_, fn){ change=fn; }};
  const saved = new Map();
  globalThis.window = {matchMedia:()=>system};
  globalThis.document = {documentElement:{dataset:{}}};
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>saved.get(key), setItem:(key,value)=>saved.set(key,value)
  }});
  initMotion();
  assert.equal(motionOff(),false);
  assert.match(motionOptions(),/value="on" selected/);
  setMotion('auto');
  assert.equal(motionOff(),true);
  system.matches=false;
  change();
  assert.equal(motionOff(),false);
  setMotion('off');
  initMotion();
  assert.equal(motionOff(),true);
  assert.equal(saved.get('koldovstvo.economy.motion'),'off');
  setMotion('on');
  assert.equal(motionOff(),false);
});
