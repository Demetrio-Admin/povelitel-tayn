import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadState,saveState,reduce,initialState} from '../src/economy/state.js';
import {freeRecipes} from '../src/economy/freeEconomy.js';
import {expansionFamiliars} from '../src/economy/expansionProgress.js';
import {sapphireOffer,mothRecipe} from '../src/economy/sapphireFamiliars.js';
import {forestView,swampView,regionView} from '../src/economy/regionalEconomy.js';

const diary = name=>readFileSync(new URL('./fixtures/economy-'+name+'.json',import.meta.url),'utf8');
const load=raw=>loadState({getItem:()=>raw},JSON.parse(raw).now);
const buy=id=>({type:'PET_SAPPHIRE',id});
const choose=id=>({type:'EXP_FAMILIAR',id});
const go=(s,...a)=>a.reduce((previous,e)=>{
  const r=reduce(previous,e);assert.ok(r.ok,JSON.stringify(e)+' '+r.message);return r.state;
},s);
const reject=(s,e)=>{const r=reduce(s,e);assert.equal(r.ok,false);assert.equal(r.state,s);};
const e=s=>s.free.expansion;

test('Four fixed prices; sapphire purchases are gated, atomic, replayable and do not auto-equip',()=>{
  const base=load(diary('forest-bb89b61'));
  const check=Object.fromEntries(['hedgehog','moth','magpie','hare'].map(i=>[i,sapphireOffer(base,i).price]));
  assert.deepEqual(check,{hedgehog:100,moth:175,magpie:275,hare:400});
  reject(initialState(0),buy('hedgehog'));
  reject(base,buy('hedgehog'));
  let s=go(base,{type:'ECON_BANK',id:'1000'});
  reject(s,buy('hare'));
  reject(s,buy('toString'));
  const old=s;
  s=go(s,buy('hedgehog'),buy('moth'),buy('magpie'));
  assert.equal(s.sapphires,old.sapphires-550);
  assert.equal(s.coins,old.coins);
  assert.equal(e(s).active,e(old).active);
  reject(s,buy('hedgehog'));
  assert.ok(expansionFamiliars(s).owned.moth);
  s=go(s,choose('moth'),choose('hedgehog'));
  assert.equal(expansionFamiliars(s).active,'hedgehog');
  assert.match(JSON.stringify(forestView(s)),/Моховой ёж ищет причину/);
  let snapshot='';
  assert.ok(saveState(s,{setItem:(_,v)=>snapshot=v}));
  assert.deepEqual(load(snapshot),s);
});

test('Ink moth offers a real optional substitute without opening recipes or waiving materials',()=>{
  const s=load(diary('estate-6a6898e'));
  const equipped=go(s,{type:'ECON_BANK',id:'250'},buy('moth'),choose('moth'));
  const prepare={...equipped,springOpen:true,inventory:{...s.inventory,herb:1,frost:1,mushroom:2}};
  const base=freeRecipes(prepare).find(x=>x.kind==='P');
  assert.equal(base.available,false);
  const a=mothRecipe(prepare,base,prepare.inventory);
  assert.equal(a.available,true);
  assert.equal(a.needs.frost,1);
  assert.equal(a.needs.herb,1);
  reject(prepare,{type:'FREE_BREW',kind:'P'});
  const brewed=go(prepare,{type:'FREE_BREW',kind:'P',choice:'moth'});
  assert.equal(brewed.inventory.frost,0);
  assert.equal(brewed.inventory.mushroom,0);
  assert.equal(brewed.brewing.product,'potion');
  reject(go(prepare,choose('kapel')),{type:'FREE_BREW',kind:'P',choice:'moth'});
  assert.equal(mothRecipe(prepare,{...base,unlocked:false},prepare.inventory),null);
});

test('The magpie forecast and hare traces expose real activity without granting any reward or solving it',()=>{
  let s=load(diary('road-f74c7f9'));
  const ready=go(s,{type:'ECON_BANK',id:'500'},buy('magpie'),choose('magpie'));
  assert.match(JSON.stringify(regionView(ready)),/слух о следующем обозе/);
  assert.doesNotMatch(JSON.stringify(regionView(go(ready,choose('kapel')))),/слух о следующем обозе/);
  const fresh=load(diary('forest-bb89b61'));
  const shore=go(fresh,{type:'EXP_WALK',id:'forest',target:'swamp'},{type:'ECON_BANK',id:'1000'},
    {type:'REGION_BUY',target:'swamp',id:'house'},{type:'REGION_BUY',target:'swamp',id:'stall'},
    {type:'REGION_BUY',target:'swamp',id:'plot'},buy('hare'),choose('hare'));
  assert.equal(e(shore).swampRegion.basket,null);
  assert.deepEqual(e(shore).swampRegion.lights.views,[]);
  assert.match(JSON.stringify(swampView(shore)),/Туманный заяц · след/);
});
