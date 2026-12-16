// Genuine pre-market diary: open the road with the same movements, recipes
// and materials as a player. Synthetic boundary states are labelled below.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadState, reduce, saveState } from '../src/economy/state.js';
import { regionView } from '../src/economy/regionalEconomy.js';
import { TRADE_TERMS,tradeView } from '../src/economy/lateEconomy.js';
import { freeSource } from '../src/economy/freeEconomy.js';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/economy-estate-6a6898e.json',import.meta.url)));
const load=(raw=fixture,now=raw.now)=>loadState({getItem:()=>JSON.stringify(raw)},now);
const exp=s=>s.free.expansion,region=s=>exp(s).regional,ledger=s=>exp(s).trade;
const {shift,visitor}=TRADE_TERMS;
const op=(type,data={})=>({type:'REGION_'+type,...data});
const retail=(type,data={})=>({type:'TRADE_'+type,...data});
const buy=id=>op('BUY',{id});
const event=(id,choice)=>op('EVENT',{id,choice});
const walk=(id,target)=>({type:'EXP_WALK',id,target});
const puzzle=target=>(id,choice='inspect')=>({type:'EXP_PUZZLE',target,id,choice});
const select=id=>({type:'EXP_FAMILIAR',id});
const road=puzzle('road'),station=puzzle('station');
const gate=walk('village','road'),back=walk('road','village');
const day45=[gate,road('innkeeper','talk'),select('veresk'),road('bridge-roots','life'),
  select('owl'),road('wheel-track','astral'),...['bridge','pine','pine','pine','inn','inn']
    .map(k=>road('waystone-'+k,'turn')),road('driver','talk'),road('road-seal','astral')];
const day67=[walk('road','station'),station('keeper','talk'),
  ...['west','center','east'].map(k=>station('sample-'+k,'life')),
  ...['west','center','east'].map(k=>station('valve-'+k,'turn')),
  station('dispatch'),station('workshop','talk'),walk('station','road')];
const mint={type:'EXP_GATHER',target:'road',id:'mistmint'};
const plant={type:'ECON_PLANT',target:'bed',item:'lunarflower'};
const loc=(opName,item,choice='one')=>op(opName,{item,choice});
const shelf=(item='potion',choice='one')=>loc('STOCK',item,choice);
const open=retail('OPEN'),homeStock=retail('STOCK',{item:'potion',choice:'all'});
const deliver=id=>op('DELIVER',{id});
const accept=(s,id)=>regionView(s).sections.find(g=>g.id==='contracts').rows.find(row=>row.id===id).buttons[0].action;
function go(s,...events) {
  for(const a of events) {
    const r=reduce(s,a);
    assert.ok(r.ok,JSON.stringify(a)+' · '+r.message);
    s=r.state;
  }
  return s;
}
function no(s,...events) {
  for(const a of events) {
    const r=reduce(s,a);
    assert.equal(r.ok,false,JSON.stringify(a)); assert.equal(r.state,s);
  }
}
function replay(s) {
  let raw;
  assert.ok(saveState(s,{setItem:(_,json)=>{raw=JSON.parse(json);}}),'journal should replay');
  const copy=load(raw);
  assert.deepEqual(copy,s);
  return copy;
}
function tick(s,ms,active=false) {
  return go(s,{type:'TICK',now:s.now+ms,active});
}
function bloom(s) {
  s=go(s,plant);
  return go(s,{type:'ECON_HARVEST',target:'bed',now:s.crop.readyAt});
}
function bottles(s,n) {
  while(s.inventory.potion<n) {
    for(const [item,limit] of [['herb',5],['mushroom',6]])while(s.inventory[item]<2) {
      const q=Array.from({length:limit},(_,j)=>freeSource(s,item+(j+1))).filter(q=>!q.locked)
        .sort((a,b)=>a.readyAt-b.readyAt)[0];
      s=go(s,{type:'GATHER',id:q.id,now:Math.max(s.now,q.readyAt)});
    }
    s=go(s,{type:'FREE_BREW',kind:'P'});
    s=go(s,{type:'COLLECT',now:s.brewing.readyAt,orderId:s.brewing.orderId});
  }
  return s;
}

test('Pre-market save, objective gate, one-way material flow, timed mint and oil, physical boundaries',()=>{
  let s=replay(load());
  assert.equal(region(s),undefined);
  assert.equal(regionView(s).unlocked,false);
  no(s,buy('house'));
  s=go(bloom(s),open,...day45.slice(0,-1));
  no(s,buy('plot'),buy('house'),buy('stall'),event('caravan','look'),op('PLANT'));
  s=go(s,day45.at(-1),mint);
  const cash=s.coins;
  s=go(s,{...buy('house'),price:0},buy('stall'),buy('plot'));
  assert.equal(s.coins,cash-390);
  assert.equal(regionView(s).capacity,12);
  no(s,buy('house'),buy('plot'),buy('stall'),buy('gardener'),buy('seller'));
  s=go(s,loc('DEPOSIT','mistmint'),op('PLANT'));
  assert.equal(s.inventory.mistmint,0);
  assert.equal(regionView(s).used,0);
  no(s,op('PLANT'),op('HARVEST'),op('BREW'));
  s=go(s,back);
  no(s,loc('DEPOSIT','resin'),op('HARVEST'),op('BREW'),event('caravan','look'));
  s=tick(replay(s),150000);
  s=go(s,gate,op('HARVEST'),loc('DEPOSIT','lunarflower'),loc('DEPOSIT','resin'));
  assert.equal(s.inventory.mistmint,2);
  assert.equal(regionView(s).used,2);
  const resin=s.inventory.resin;
  s=go(s,op('BREW'));
  assert.equal(s.inventory.resin,resin);
  assert.equal(s.inventory.mistmint,1);
  assert.equal(regionView(s).used,0);
  assert.equal(region(s).brew.at-s.now,85000);
  no(s,op('BREW'),op('COLLECT'));
  s=tick(replay(s),85000);
  s=go(s,op('COLLECT'));
  assert.equal(s.inventory.mintoil,1);
  no(s,op('COLLECT'));
  s=go(s,shelf('mintoil'));
  assert.equal(s.inventory.mintoil,0);
  no(s,shelf('mintoil'),op('SERVE',{step:'0'}));
  s=tick(s,shift);
  assert.equal(region(s).sold,0);
  s=tick(s,visitor-1,true);
  assert.equal(region(s).sold,0);
  s=tick(s,1,true);
  assert.deepEqual([region(s).sold,s.coins,ledger(s).demand],[1,cash-390+50,16]);
  replay(s);
});

test('No purchase or Savva gate on caravan jobs. City or inn, only one reward for one common slot. No re-roll.',()=>{
  let s=go(bottles(load(),4),...day45);
  no(s,event('caravan','city'),event('rain','raise'));
  s=go(s,event('caravan','look'));
  const inn=go(s,event('caravan','inn'));
  s=go(s,event('caravan','city'));
  assert.equal(ledger(s).opened,false);
  const id='mint-lamp',cash=s.coins;
  const order=accept(s,id);
  no(s,event('caravan','inn'),event('caravan','look'),accept(inn,id),deliver(id),op('ACCEPT',{id}));
  s=go(s,order);
  assert.deepEqual([ledger(s).contracts[id].item,ledger(s).contracts[id].net],['potion',66]);
  assert.equal(ledger(inn).contracts[id],undefined);
  no(s,order,accept(s,'road'));
  s=tick(replay(s),2*shift);
  s=go(s,back,open);
  assert.equal(ledger(s).opened,true);
  no(s,open,retail('DELIVER',{id}),retail('CANCEL',{id}),retail('CONTRACT',{id}),deliver(id));
  assert.ok(tradeView(s).sections.find(g=>g.id==='contracts').rows.find(q=>q.id===id).title.includes('тракт'));
  s=go(s,gate,deliver(id));
  assert.deepEqual([s.coins-cash,s.inventory.potion,ledger(s).contractsNet],[66,1,66]);
  no(s,deliver(id),order,event('caravan','look'),event('rain','fire'));
  s=go(s,event('rain','raise'));
  no(s,event('rain','raise'),event('rain','wax'));
  s=go(s,event('rain','fire'));
  assert.equal(region(s).rain,'done');
  no(s,event('rain','fire'));
  s=go(s,back);
  no(s,retail('CONTRACT',{id}));
  s=tick(replay(s),shift);
  assert.equal(region(s).caravan,null);
  s=go(s,gate,event('caravan','look'));
  no(s,order);
  replay(s);
});
test('Inn route saves one dry resin. Accepting does not duplicate stock; cancel is neither a refund nor a reroll.',()=>{
  let s=go(bloom(load()),...day45,mint,buy('house'),event('caravan','look'),event('caravan','inn'),
    event('rain','raise'),event('rain','fire'));
  const id='mint-lamp',cash=s.coins,initial={...s.inventory};
  s=go(s,accept(s,id),op('CANCEL',{id}));
  assert.deepEqual(s.inventory,initial);
  s=go(s,accept(s,id));
  no(s,deliver(id));
  s=go(s,op('BREW'));
  assert.equal(s.inventory.resin,initial.resin);
  assert.equal(region(s).dryResin,false);
  s=go(tick(s,85000),op('COLLECT'),loc('DEPOSIT','mintoil'),deliver(id));
  assert.deepEqual([s.coins-cash,regionView(s).used,region(s).orders],[68,0,1]);
  no(s,deliver(id));
  s=go(tick(s,300000),mint,op('BREW'));
  assert.equal(s.inventory.resin,initial.resin-1);
  replay(s);
});
test('Central and regional reservations consume one another’s slot and quota even through shift boundaries',()=>{
  let s=go(bottles(go(load(),open),8),...day45,back,retail('CONTRACT',{id:'road'}),gate);
  const q=regionView(s).sections.find(g=>g.id==='contracts').rows;
  assert.equal(q.find(x=>x.id==='road').buttons.length,0);
  no(s,accept(s,'mint-lamp'),deliver('road'),op('CANCEL',{id:'road'}));
  s=go(s,back,retail('DELIVER',{id:'road'}),gate);
  assert.equal(regionView(s).sections.find(g=>g.id==='contracts').rows.find(x=>x.id==='road').buttons.length,0);
  s=tick(s,2*shift);
  const stale=accept(s,'road');
  no(tick(s,shift),stale);
  s=go(s,stale,deliver('road'),back);
  no(s,retail('CONTRACT',{id:'road'}));
  replay(s);
});
test('Two shops, one demand ledger. Assigned local seller does not pull from the home stock or refill empty shelves',()=>{
  let s=go(bottles(go(load(),open),10),...day45,buy('stall'),shelf());
  no(s,buy('seller'));
  s=tick(s,visitor,true);
  s=go(s,buy('seller'),shelf('potion','all'),back,retail('BUY',{id:'seller'}),homeStock);
  const cash=s.coins;
  assert.equal(ledger(s).stock.potion,5);
  assert.equal(region(s).shelf.potion,4);
  s=tick(s,10*visitor);
  assert.equal(s.coins-cash,5*21);
  assert.equal(ledger(s).demand,0);
  assert.equal(ledger(s).sold+region(s).sold,6);
  assert.equal(ledger(s).week.sales,6);
  assert.equal(region(s).shelf.potion+ledger(s).stock.potion,4);
  s=tick(replay(s),shift*10);
  assert.deepEqual([ledger(s).sold+region(s).sold,s.coins-cash],[10,9*21]);
  s=tick(s,shift*10000);
  assert.equal(s.coins-cash,9*21);
  replay(s);
});
test('Earned or test sapphires replace, never stack with, ordinary fittings. Gardener assignment stops after two crops.',()=>{
  let s=go(load(),{type:'ECON_BANK',id:'1000'},...day45,mint,buy('house'),buy('plot'),buy('stall'),op('PLANT'));
  const before=s.sapphires;
  s=go(s,buy('gemglass'),buy('gemhearth'),buy('gemshelf'));
  assert.equal(s.sapphires,before-590);
  assert.equal(region(s).crop.at-s.now,150000);
  no(s,buy('gemglass'),buy('glass'),buy('hearth'),buy('shelf'),op('PLANT',{choice:'help'}),buy('gardener'));
  s=go(tick(s,150000),op('HARVEST'),buy('gardener'),op('PLANT',{choice:'help'}));
  assert.equal(region(s).crop.at-s.now,255000);
  s=go(tick(s,shift*60),op('HARVEST'));
  assert.equal(s.inventory.mistmint,4);
  assert.equal(region(s).crop,null);
  replay(s);
});
test('Boundary cases: no forced overflow, no disappearance on overflow, one actual cargo, delayed when full',()=>{
  let s=go(bottles(go(load(),open),4),...day45,buy('house'));
  s=go(s,accept(s,'road'),deliver('road'),...day67,buy('courier'));
  // Synthetic full chest and inventory ensure both independent capacities bind.
  s={...s,inventory:{herb:50},free:{...s.free,expansion:{...exp(s),storage:{...exp(s).storage,chest:{herb:100}}}}};
  s=go(s,loc('DEPOSIT','herb','all'));
  assert.equal(regionView(s).used,12);
  no(s,loc('DEPOSIT','herb'),loc('WITHDRAW','__proto__'),loc('DEPOSIT','constructor'));
  s=go(s,loc('SHIP','herb','all'));
  assert.equal(regionView(s).used,8);
  assert.equal(region(s).cargo.n,4);
  no(s,loc('SHIP','herb'));
  s=tick(s,120000);
  assert.equal(region(s).cargo.n,4);
  s=go(s,back,{type:'STORE_WITHDRAW',item:'herb',choice:'all'});
  s=tick(s,1);
  assert.equal(region(s).cargo,null);
  assert.equal(s.inventory.herb+region(s).stock.herb+exp(s).storage.chest.herb,150);
  s=tick(s,shift*70);
  assert.equal(region(s).shipments,1);
});
test('Before Savva, the second offer rotates on the Road clock, not on reload; an accepted quote remains fixed after advancing the plot',()=>{
  let s=go(load(),...day45);
  const old=accept(s,'road');
  const at=s.now+shift;
  assert.equal(ledger(s),undefined);
  const preview=regionView(s,at);
  const after=tick(s,shift);
  assert.deepEqual(preview.sections.find(q=>q.id==='contracts'),regionView(after).sections.find(q=>q.id==='contracts'));
  assert.notDeepEqual(accept(after,'road'),old);
  no(after,old);
  s=go(s,old);
  const signed=ledger(s).contracts.road;
  assert.equal(signed.n,2);
  s=go(tick(s,3*shift),...day67);
  assert.deepEqual(ledger(s).contracts.road,signed);
  s=go(s,op('CANCEL',{id:'road'}));
  const next=accept(s,'road');
  assert.notEqual(next.orderId,old.orderId);
  no(s,old);
  replay(go(s,next));
});
test('Ordinary materials come from the road, not the home chest. Competing gifts never stack and shelf space really changes.',()=>{
  const prep=go(bloom(load()),{type:'CAST',spell:'fire',target:'resin1'},
    walk('village','forest'),{type:'EXP_GATHER',target:'forest',id:'forestroot'},
    {type:'EXP_GATHER',target:'forest',id:'treesap'},walk('forest','swamp'),
    {type:'EXP_GATHER',target:'swamp',id:'mistflower'},
    walk('swamp','forest'),walk('forest','village'),{type:'ECON_BUY',id:'workshop'},
    {type:'ECON_PROCESS',id:'rootpowder'});
  function batch(s,kind) {
    const b=go(s,{type:'FREE_BREW',kind});
    return go(b,{type:'COLLECT',now:b.brewing.readyAt,orderId:b.brewing.orderId});
  }
  let s=go(batch(batch(prep,'REEDWAX'),'ROOTLACQUER'),open,{type:'ECON_BANK',id:'1000'},
    {type:'STORE_DEPOSIT',item:'reedwax',choice:'one'},...day45,mint,buy('house'));
  no(s,buy('hearth'));
  assert.equal(exp(s).storage.chest.reedwax,1);
  s=go(s,back,{type:'STORE_WITHDRAW',item:'reedwax',choice:'one'},gate,loc('DEPOSIT','reedwax'),buy('hearth'));
  assert.equal(regionView(s).used,0);
  assert.equal(regionView(s).offers.find(q=>q.id==='gemhearth').exclusive,true);
  no(s,buy('gemhearth'),buy('hearth'));
  s=go(s,op('BREW'));
  assert.equal(region(s).brew.at-s.now,76500);
  s=go(s,...day67,buy('stall'),buy('shelf'),buy('rack'));
  assert.equal(regionView(s).capacity,16);
  assert.equal(s.inventory.rootlacquer,0);
  no(s,buy('gemshelf'));
  s=go(bottles(go(s,back),8),gate,shelf('potion','all'));
  assert.equal(region(s).shelf.potion,6);
  no(s,shelf());
  s=go(s,op('UNSTOCK',{item:'potion'}));
  assert.equal(s.inventory.potion,8);
  replay(s);
});
test('A real shipment is deducted before transport and enters the chest once, including across reload',()=>{
  let s=go(bottles(go(load(),open),4),...day45,buy('house'));
  no(s,buy('courier'));
  s=go(s,accept(s,'road'),deliver('road'),...day67,buy('courier'),loc('DEPOSIT','potion','all'));
  const bag=s.inventory.potion,here=regionView(s).used,home=exp(s).storage.chest.potion||0;
  s=go(s,loc('SHIP','potion','all'));
  assert.equal(regionView(s).used,0);
  no(s,loc('WITHDRAW','potion'));
  s=tick(replay(s),119999);
  assert.equal(exp(s).storage.chest.potion||0,home);
  assert.equal(region(s).cargo.n,here);
  s=tick(s,1);
  assert.equal(exp(s).storage.chest.potion,home+here);
  assert.equal(s.inventory.potion,bag);
  assert.equal(region(s).shipments,1);
  replay(s);
});
