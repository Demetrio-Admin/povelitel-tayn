/**
 * Integration of the old published ledger with the new story, storage,
 * economy, and familiar rules. Fixtures are from actual 49f7b19 UI play.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { test } from 'node:test';
import { initialState, loadState, reduce, saveState, SAVE_KEY } from '../src/economy/state.js';
import { freeBoard, freeRecipes, freeTrial } from '../src/economy/freeEconomy.js';
import { expansionStatus } from '../src/economy/expansionProgress.js';
import { BRAZIERS, RUNES } from '../src/economy/springAdventure.js';
import { homeInventory, storageStatus } from '../src/economy/expansionInventory.js';
import { expansionBudget, expansionShop, hasExpansionUpgrade } from '../src/economy/expansionEconomy.js';
import { SCENE_LAYOUT, SCENE_RESOURCES, sceneApproach, sceneNav, sceneRange } from '../src/economy/expansionWorld.js';
import { findPath } from '../src/world/nav.js';

const fixture = JSON.parse(await fs.readFile(new URL('./fixtures/economy-v06-baseline-49f7b19.json',import.meta.url),'utf8'));
const key = SAVE_KEY+'.trial7';
const exp = s=>s.free.expansion;
const old = raw => {
  const packed=JSON.parse(raw);
  assert.equal(packed.familiarRevision,1);
  assert.ok(packed.brewing.readyAt>packed.now && packed.crop.readyAt>packed.now);
  assert.ok(packed.free.accepted.length);
  assert.equal(packed.free.expansion,undefined);
  assert.equal(packed.free.adventure.claimed,true);
  assert.equal(packed.free.adventure.familiar.cache2Claimed,true);
  const loaded=loadState({getItem:()=>raw},packed.now);
  const {familiarRevision,...projected}=packed;
  // Undefined-only recipe fields are deliberately omitted in the raw JSON.
  assert.deepEqual(JSON.parse(JSON.stringify(loaded)),projected,'Old rules or save projection changed');
  return loaded;
};
function play(s,...actions) {
  for(const a of actions){
    const c=typeof a==='string'?{type:a}:a;
    const prev=JSON.stringify(s), r=reduce(s,c);
    assert.ok(r.ok,JSON.stringify(c)+': '+r.message);
    assert.equal(JSON.stringify(s),prev,'Mutated earlier state');
    s=r.state;
  }
  return s;
}
function no(s,...actions) {
  const prev=JSON.stringify(s);
  for(const a of actions){
    const r=reduce(s,a);
    assert.equal(r.ok,false,JSON.stringify(a));
    assert.equal(r.state,s);
    assert.ok(r.message);
    assert.equal(JSON.stringify(s),prev);
  }
}
function reload(s) {
  const mem=new Map(), storage={ getItem:k=>mem.get(k), setItem:(k,v)=>mem.set(k,v) };
  assert.ok(saveState(s,storage));
  const revived=loadState(storage,s.now);
  assert.deepEqual(revived,s);
  return revived;
}
const one = (target,id,choice) => ({type:'EXP_PUZZLE',target,id,choice});
const enter = (target,choice) => ({type:'EXP_ENTER',target,choice});
const sell = item => ({type:'FREE_RAW',item});
const pick = (target,id) => ({type:'EXP_GATHER',target,id});
const pet = id => ({type:'EXP_FAMILIAR',id});
const choose=(spell,choice)=>({type:'FREE_TRIAL',spell,choice});
const begin={type:'EXPANSION_START'};
const compose=(x,id,step)=>({type:x,id,step});
const transfers=(type,item,choice)=>({ type:'STORE_'+type,item,choice });
const count = (s,k)=>(s.inventory[k]||0)+(exp(s).storage.chest[k]||0)+(exp(s).storage.overflow[k]||0);

function first(s) {
  const start = s, w=s.coins, xp=s.xp;
  s=play(s,enter('garden'));
  no(s,one('mill','stone-west','bank'),one('garden','mirror-west','0'));
  s=play(s,one('garden','mirror-west','1'),one('garden','mirror-east','3'));
  assert.ok(exp(s).garden.done);
  assert.equal(s.coins,w+25); assert.equal(s.xp,xp+10);
  no(s,one('garden','mirror-west','0'));
  s=play(s,'EXP_EXIT',enter('mill'),one('mill','stone-west','bank'),one('mill','stone-east','bank'),
    one('mill','gate-west','open'),one('mill','gate-center','closed'),one('mill','gate-east','open'));
  assert.ok(exp(s).mill.done);
  assert.deepEqual([s.coins,s.xp],[w+70,xp+25]);
  s=play(s,'EXP_EXIT',enter('chamber'));
  no(s,one('chamber','ember-roots','fire'));
  s=play(s,one('chamber','mural','inspect'),one('chamber','record','inspect'));
  no(s,one('chamber','ember-tide','fire'));
  s=play(s,one('chamber','ember-roots','fire'),one('chamber','ember-moon','fire'),one('chamber','ember-tide','fire'),'EXP_EXIT');
  assert.deepEqual([s.coins,s.xp,s.sapphires],[w+100,xp+45,start.sapphires]);
  assert.ok(exp(s).lens.owned);
  assert.equal(expansionStatus(s).day,1);
  assert.deepEqual(s.brewing,start.brewing);
  assert.deepEqual(s.crop,start.crop);
  assert.deepEqual(s.free.accepted,start.free.accepted);
  return reload(s);
}

function second(s,school) {
  const spell=school==='tk'?'telekinesis':school;
  while (freeTrial(s,school).available) {
    const t=freeTrial(s,school);
    const right=t.choices.find(c=>!c.id.startsWith('miss-'));
    s=play(s,choose(spell,right.id));
  }
  s=play(s,{type:'FREE_BUY',id:school});
  assert.equal(s.magic[spell],2);
  assert.equal(s.magic[school==='tk'?'fire':'telekinesis'],1);
  no(s,enter('forest'),enter('forest',school==='tk'?'fire':'telekinesis'));
  s=play(s,enter('forest',spell));
  assert.equal(exp(s).forest.route,spell);
  no(s,one('forest','tree-heart','life'),pick('forest','forestroot'),enter('swamp'));
  s=play(s,one('forest','root-trace','inspect'),one('forest','fawn','life'),pick('forest','forestroot'),
    one('forest','tree-stones','telekinesis'),one('forest','tree-bramble','fire'));
  assert.equal(s.magic.life,1);
  no(s,one('forest','tree-roots','veresk'));
  s=play(s,pet('veresk'),one('forest','tree-roots','veresk'),one('forest','tree-heart','life'),
    pick('forest','pollen'),pick('forest','treesap'),one('forest','swamp-trace','inspect'),'EXP_EXIT');
  assert.equal(expansionStatus(s).day,3);
  assert.ok(exp(s).forest.done&&exp(s).forest.restored);
  return reload(s);
}

function third(s) {
  s=play(s,enter('swamp'),one('swamp','herbalist','talk'));
  no(s,one('swamp','swamp-water','kapel'),one('swamp','owl','rescue'),pick('swamp','astraldust'));
  s=play(s,pet('kapel'),one('swamp','swamp-water','kapel'));
  no(s,one('swamp','swamp-roots','veresk'));
  s=play(s,pet('veresk'),one('swamp','swamp-roots','veresk'),
    one('swamp','reflect-leaf','inspect'),one('swamp','reflect-moon','inspect'));
  assert.deepEqual(exp(s).swamp.reflections,[]);
  assert.equal(s.magic.astral||0,0);
  s=play(s,one('swamp','reflect-leaf','inspect'),one('swamp','reflect-eye','inspect'),one('swamp','reflect-moon','inspect'));
  no(s,one('swamp','astral-echo','astral'));
  s=play(s,one('swamp','owl','rescue'),one('swamp','astral-echo','astral'));
  assert.equal(s.magic.astral,1);
  no(s,one('swamp','owl','rescue'),one('swamp','astral-echo','astral'),one('swamp','reflect-moon','inspect'));
  s=play(s,pick('swamp','marshreed'),pick('swamp','mistflower'),pick('swamp','astraldust'),pet('owl'),'EXP_EXIT');
  assert.equal(expansionStatus(s).complete,true);
  return reload(s);
}

test('Both old current heroes are byte-exact in economy, orders and timers at the v0.6 history boundary',()=>{
  for (const profile of Object.values(fixture.routes)) {
    const before=old(profile[key]), migrated=reload(play(before,begin));
    const {now,history,free,...fields}=migrated;
    const {now:_,history:__,free:prior,...expected}=before;
    const {expansion,...unchanged}=free;
    assert.deepEqual(fields,expected);
    assert.deepEqual(unchanged,prior);
    assert.equal(now,before.now);
    assert.deepEqual(history.slice(0,-1),before.history);
    assert.equal(history.at(-1).type,'EXPANSION_START');
    assert.equal(expansion.active,'kapel');
    assert.deepEqual(expansion.storage,{bagLevel:0,chestLevel:0,chest:{},overflow:{}});
    assert.equal(storageStatus(migrated).bagLimit,50);
    assert.equal(storageStatus(migrated).chestLimit,100);
    no(migrated,begin,enter('forest'),enter('swamp'),{type:'PET_DEMO',id:'salamander'});
  }
});

test('A genuine overfilled old bag can refuse renewable pickups, reserve unique rewards, and recover all stock',()=>{
  const before=old(fixture.overflow[key]), bag=Object.values(before.inventory).reduce((a,b)=>a+b,0);
  assert.ok(bag>50);
  let s=play(before,begin);
  assert.equal(storageStatus(s).bagUsed,bag);
  no(s,{type:'GATHER',id:'herb1'},transfers('DEPOSIT','resin','all'));
  const readyAt=s.brewing.readyAt, product=s.brewing.product, qty=s.brewing.count;
  s=reload(play(s,{type:'COLLECT',now:readyAt,orderId:s.brewing.orderId}));
  assert.equal(s.brewing,null);
  assert.equal(exp(s).storage.overflow[product],qty);
  assert.equal(count(s,product),(before.inventory[product]||0)+qty);
  no(s,{type:'COLLECT',now:readyAt},transfers('CLAIM',product,'all'));
  s=first(s);
  assert.equal(exp(s).storage.overflow.seedLunarflower,1);
  assert.equal(s.inventory.resin,before.inventory.resin);
  s=play(s,transfers('DEPOSIT','resin','one'));
  no(s,transfers('WITHDRAW','resin','one'));
  s=reload(play(s,transfers('DEPOSIT','resin','all'),transfers('WITHDRAW','resin','one'),
    transfers('CLAIM','seedLunarflower','all'),transfers('CLAIM',product,'all')));
  assert.equal(s.inventory.resin,1);
  assert.equal(exp(s).storage.chest.resin,before.inventory.resin-1);
  assert.equal(count(s,'resin'),before.inventory.resin);
  assert.equal(count(s,product),(before.inventory[product]||0)+qty);
  assert.equal(s.inventory.seedLunarflower,1);
  assert.equal(storageStatus(s).overflowUsed,0);
  const ch=storageStatus(s).upgrades.find(o=>o.id==='chest');
  assert.ok(ch.available);
  s=play(s,compose('STORE_EXPAND','chest','1'));
  assert.equal(storageStatus(s).chestLimit,125);
  no(s,compose('STORE_EXPAND','chest','1'),compose('STORE_EXPAND','bag','1'));
});

test('Two free entrance alternatives and all three installments, resource gates, and no double payouts',()=>{
  for(const [hero,school] of [['witch','tk'],['warlock','fire']]){
    const before=old(fixture.routes[hero][key]);
    let s=play(before,begin);
    for(const id of ['R','O','M','L']) assert.equal(freeRecipes(s).find(r=>r.kind===id).unlocked,false);
    no(s,enter('forest','fire'),enter('swamp'),{type:'PET_DEMO',id:'dragon'},sell('astraldust'));
    s=third(second(first(s),school));
    assert.equal(s.coins,before.coins+260);
    assert.equal(s.xp,before.xp+150);
    assert.equal(s.sapphires,before.sapphires);
    assert.deepEqual(s.brewing,before.brewing);
    assert.deepEqual(s.crop,before.crop);
    assert.deepEqual(s.free.accepted,before.free.accepted);
    assert.ok(['R','O','M','L'].every(kind=>freeRecipes(s).find(r=>r.kind===kind).unlocked));
    assert.equal(count(s,'forestroot'),1);
    assert.equal(count(s,'marshreed'),2);
    assert.equal(count(s,'astraldust'),1);
    assert.equal(s.history.filter(a=>a.type==='EXPANSION_START').length,1);
    assert.ok(!s.history.some(a=>a.type==='PET_DEMO'||a.type==='STORE_EXPAND'||a.type==='ECON_PREMIUM'));
    for(const id of ['floor','workshop','facade']) assert.equal(expansionShop(s).offers.find(o=>o.id===id).available,true);
    assert.deepEqual(Object.values(expansionBudget).map(x=>[x.income,x.spending]),[[280,620],[380,730],[420,1140]]);
  }
});

test('A completed free ledger crafts using home inventory; the optional local demo never touches currencies',()=>{
  let s=third(second(first(play(old(fixture.routes.witch[key]),begin)),'tk'));
  s=play(s,{type:'COLLECT',now:s.brewing.readyAt,orderId:s.brewing.orderId},
    {type:'HARVEST',now:Math.max(s.crop.readyAt,s.brewing.readyAt)});
  assert.ok(s.inventory.herb>=2);
  const before=s, p=s.inventory.potion;
  s=play(s,transfers('DEPOSIT','herb','all'),{type:'ECON_BUY',id:'floor'});
  assert.equal(s.coins,before.coins-30);
  assert.ok(hasExpansionUpgrade(s,'floor'));
  no(s,{type:'ECON_BUY',id:'floor'});
  assert.equal(s.inventory.herb,0);
  assert.ok(homeInventory(s).herb>=2);
  s=play(s,{type:'FREE_BREW',kind:'R'});
  assert.equal(s.brewing.product,'restorative');
  assert.equal(exp(s).storage.chest.herb,before.inventory.herb-1);
  s=reload(play(s,{type:'COLLECT',orderId:s.brewing.orderId,now:s.brewing.readyAt}));
  assert.deepEqual([s.inventory.restorative,s.inventory.potion],[1,p]);
  const wallet=[s.coins,s.sapphires,s.xp], active=exp(s).active;
  for(const id of ['salamander','griffin','dragon']){
    const inventory=s.inventory;
    s=reload(play(s,{type:'PET_DEMO',id}));
    assert.deepEqual([s.coins,s.sapphires,s.xp],wallet);
    assert.deepEqual(s.inventory,inventory);
    assert.equal(exp(s).active,active);
    no(s,{type:'PET_DEMO',id});
  }
  s=reload(play(s,pet('salamander'),pet('griffin'),pet('dragon')));
  assert.equal(exp(s).active,'dragon');
  assert.deepEqual([s.coins,s.sapphires,s.xp],wallet);
});

test('Every gesture target and regional resource has a finite reachable approach in its unlocked scene',()=>{
  const finished=third(second(first(play(old(fixture.routes.witch[key]),begin)),'tk'));
  for (const [id,map] of Object.entries(SCENE_LAYOUT)) {
    const nav=sceneNav(id,{...exp(finished),late:{road:{roots:true}}});
    for (const p of [...Object.values(map.controls),...SCENE_RESOURCES[id]||[]]) {
      const target=sceneApproach(p);
      assert.ok(Number.isFinite(target.x)&&Number.isFinite(target.y),
        id+'/'+p.id+' has invalid approach '+JSON.stringify(p.approach));
      const route=findPath(nav,map.spawn,target);
      assert.ok(route?.end, id+'/'+p.id+' has no route from spawn');
      assert.ok(Math.hypot(route.end.x-p.x,route.end.y-p.y)<=sceneRange,
        id+'/'+p.id+' stops outside physical interaction range');
    }
  }
});

test('Fresh minimum free route needs one ordinary sale, base Kapel and one magic rank II, not any upgrade bundle',()=>{
  const gather=id=>({type:'GATHER',id}), spell=(spell,target)=>({type:'CAST',spell,target});
  const time=Date.UTC(2026,11,15,8);
  let s=play(initialState(time),{type:'SELECT',hero:'witch'},'INTRO',
    ...['cobweb','rubbish','broom'].map(id=>({type:'CLEAN',id})),
    gather('wood1'),gather('stone1'),gather('stone2'),{type:'REPAIR',target:'hearth'},spell('fire','hearth'),
    gather('wood2'),{type:'REPAIR',target:'cauldron'},'GORAN',gather('herb1'),spell('telekinesis','log'),
    gather('mushroom1'),{type:'ADD',item:'herb'},{type:'ADD',item:'mushroom'},'BREW');
  s=play(s,{type:'COLLECT',now:s.brewing.readyAt},'HEAL',{type:'FREE_START',id:'trial7'},begin);
  const order=freeBoard(s).find(q=>q.slot==='P');
  s=play(s,{type:'FREE_ACCEPT',orderId:order.id,target:order.target},
    ...['herb2','herb3','mushroom2','mushroom3'].map(gather),{type:'FREE_BREW',kind:'P'});
  s=play(s,{type:'COLLECT',now:s.brewing.readyAt,orderId:s.brewing.orderId},
    {type:'FREE_SELL',orderId:order.id,target:order.target},'SPRING_START',
    ...RUNES.map(id=>({type:'SPRING_MOVE',id,choice:id})),
    ...BRAZIERS.map(b=>({type:'SPRING_HEAT',id:b.id,choice:String(b.min)})),'SPRING_AWAKEN');
  // The familiar's original optional first cache and upgrade shop aren't required.
  assert.equal(s.orders,1);
  assert.equal(s.free.adventure.claimed,false);
  assert.equal(s.coins,60);
  const done=third(second(first(s),'tk'));
  assert.equal(done.orders,1);
  assert.deepEqual(done.history.filter(a=>a.type==='FREE_BUY').map(a=>a.id),['tk']);
  assert.ok(!done.history.some(a=>a.type.startsWith('PET_')||['FREE_PREMIUM','STORE_EXPAND','ECON_BUY','FOX_UPGRADE'].includes(a.type)));
  assert.equal(done.sapphires,5);
  assert.equal(expansionStatus(done).complete,true);
});
