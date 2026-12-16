import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadState, reduce, saveState } from '../src/economy/state.js';
import { forestView, regionView } from '../src/economy/regionalEconomy.js';
import { FOREST_ORDER, TRADE_TERMS, forestSlot } from '../src/economy/lateEconomy.js';
import { freeBoard, freeSource } from '../src/economy/freeEconomy.js';
import { expansionSource } from '../src/economy/expansionProgress.js';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/economy-estate-6a6898e.json', import.meta.url)));
const load=(raw=fixture,now=raw.now)=>loadState({getItem:()=>JSON.stringify(raw)},now);
const E=s=>s.free.expansion,R=s=>E(s).forestRegion,T=s=>E(s).trade,roadWorks=s=>E(s).regional;
const count=(s,item)=>s.inventory[item]||0;
const {shift,visitor}=TRADE_TERMS;
const forest=(name,props={})=>({type:'REGION_'+name,target:'forest',...props});
const road=(name,props={})=>({type:'REGION_'+name,...props});
const trade=(name,props={})=>({type:'TRADE_'+name,...props});
const buy=id=>forest('BUY',{id});
const estate=id=>({type:'ECON_BUY',id});
const walk=(id,target)=>({type:'EXP_WALK',id,target});
const puzzle=target=>(id,choice='inspect')=>({type:'EXP_PUZZLE',target,id,choice});
const select=id=>({type:'EXP_FAMILIAR',id});
const toForest=walk('village','forest'),back=walk('forest','village');
const toRoad=walk('village','road'),backRoad=walk('road','village');
const roadPuzzle=puzzle('road'),station=puzzle('station');
const roadPath=[toRoad,roadPuzzle('innkeeper','talk'),select('veresk'),roadPuzzle('bridge-roots','life'),
  select('owl'),roadPuzzle('wheel-track','astral'),...['bridge','pine','pine','pine','inn','inn']
    .map(k=>roadPuzzle('waystone-'+k,'turn')),roadPuzzle('driver','talk'),roadPuzzle('road-seal','astral')];
const stationPath=[walk('road','station'),station('keeper','talk'),
  ...['west','center','east'].map(k=>station('sample-'+k,'life')),
  ...['west','center','east'].map(k=>station('valve-'+k,'turn')),
  station('dispatch'),station('workshop','talk'),walk('station','road')];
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
function gather(s,id) {
  const q=expansionSource(s,id);
  return go(s,{type:'EXP_GATHER',target:q.scene,id,now:Math.max(s.now,q.readyAt)});
}
function batch(s,kind) {
  const b=go(s,{type:'FREE_BREW',kind});
  return go(b,{type:'COLLECT',now:b.brewing.readyAt,orderId:b.brewing.orderId});
}
function bottles(s,n) {
  while(count(s,'potion')<n) {
    for(const [item,limit] of [['herb',5],['mushroom',6]])while(count(s,item)<2) {
      const q=Array.from({length:limit},(_,j)=>freeSource(s,item+(j+1))).filter(q=>!q.locked)
        .sort((a,b)=>a.readyAt-b.readyAt)[0];
      s=go(s,{type:'GATHER',id:q.id,now:Math.max(s.now,q.readyAt)});
    }
    s=batch(s,'P');
  }
  return s;
}
const tradeOpen=trade('OPEN');
const rootPlant=forest('PLANT',{id:'plot'}),rootHarvest=forest('HARVEST',{id:'plot'});
const switchWater=choice=>forest('EVENT',{id:'irrigation',choice});
const checkSeed=choice=>forest('EVENT',{id:'seeds',choice});
const lookCanal=[switchWater('look'),switchWater('life'),switchWater('lever')];
const lookSeeds=[checkSeed('look'),checkSeed('bell'),checkSeed('life')];
const deliver=forest('DELIVER',{id:FOREST_ORDER});
const cancel=forest('CANCEL',{id:FOREST_ORDER});
const offer=s=>forestView(s).sections.find(q=>q.id==='contracts').rows[0];
const request=s=>offer(s).buttons.find(b=>b.action.type==='REGION_ACCEPT')?.action;
const collect=forest('COLLECT');
const brew=forest('BREW');
const mill=forest('PROCESS',{id:'rootpowder'});
const transfer=(name,item,choice='one')=>forest(name,{item,choice});
const villageLacquer=s=>freeBoard(s).find(q=>q.kind==='ROOTLACQUER');
function prep(s) {
  s=go(gather(go(s,toForest),'forestroot'),back,estate('workshop'),estate('seeds'),toForest);
  return gather(gather(s,'forestroot'),'treesap');
}
function makeLacquerAtHome(s) {
  s=gather(gather(go(s,estate('workshop'),toForest),'forestroot'),'treesap');
  s=go(s,back,{type:'ECON_PROCESS',id:'rootpowder'});
  return batch(s,'ROOTLACQUER');
}

test('Unlock on the original oak receipt, before the marsh trace or Savva; neither bridge nor house is compulsory',()=>{
  let s=replay(load());
  assert.equal(R(s),undefined);
  assert.equal(forestView(s).atForest,false);
  assert.equal(forestView(s).unlocked,true);
  no(s,buy('house'));
  const index=fixture.history.findIndex(a=>a.id==='tree-heart'),a=fixture.history[index];
  s=load({...fixture,now:a.now,history:fixture.history.slice(0,index)});
  assert.equal(forestView(s).unlocked,false);
  no(s,buy('house'),switchWater('look'));
  s=go(s,a);
  assert.equal(E(s).forest.done,false);
  assert.equal(forestView(s).unlocked,true);
  assert.equal(forestView(s).atForest,true);
  assert.equal(forestView(s).irrigationOpen,true);
  assert.equal(forestView(s).seedsOpen,true);
  no(s,brew);
  const stall=go(s,buy('stall'));
  no(stall,forest('PRICE',{choice:'low'}),transfer('STOCK','potion'));
  const old=s.coins;
  s=go(s,buy('house'),puzzle('forest')('swamp-trace'),walk('forest','swamp'));
  assert.equal(s.coins,old-120+20);
  assert.equal(R(s).owned.house,true);
  assert.equal(T(s).opened,false);
  assert.equal(roadWorks(s),undefined);
  assert.equal(forestView(s).capacity,12);
  no(s,buy('house'),brew,forest('STOCK',{item:'potion',choice:'one'}));
  replay(s);
});
test('Real nursery and local mill, independent oven and bag. One crop and exact lacquer recipe survive leaving and reload',()=>{
  let s=prep(load()),cash=s.coins;
  no(s,mill,brew);
  s=go(s,buy('house'),buy('plot'),buy('stall'));
  assert.equal(s.coins,cash-275);
  s=go(s,transfer('DEPOSIT','forestroot'),rootPlant);
  assert.equal(count(s,'forestroot'),0);
  assert.equal(forestView(s).used,0);
  no(s,rootHarvest,rootPlant,mill,buy('plot2'),buy('gemplot2'));
  s=go(s,back);
  no(s,rootHarvest,mill,brew);
  s=go(tick(replay(s),150000),toForest,rootHarvest);
  assert.equal(count(s,'forestroot'),2);
  s=go(s,transfer('DEPOSIT','forestroot'),mill,transfer('DEPOSIT','rootpowder'),transfer('DEPOSIT','treesap'),
    transfer('DEPOSIT','resin'));
  const before=s.inventory.resin;
  s=go(s,brew);
  assert.equal(forestView(s).used,0);
  assert.equal(s.inventory.resin,before);
  assert.equal(R(s).brew.at-s.now,80000);
  no(s,brew,collect);
  s=go(s,back);
  no(s,collect);
  s=go(tick(replay(s),80000),toForest,collect);
  assert.equal(count(s,'rootlacquer'),1);
  no(s,collect,transfer('STOCK','rootlacquer'));
  replay(s);
});
test('Public irrigation opens a paid shared commission, with a fixed accepted offer across shifts and no forced build',()=>{
  let s=go(makeLacquerAtHome(load()),toForest),cash=s.coins,xp=s.xp;
  no(s,switchWater('life'),switchWater('lever'),switchWater('public'),switchWater('private'));
  s=go(s,...lookCanal);
  no(s,switchWater('private'),switchWater('life'));
  s=go(s,switchWater('public'));
  assert.equal(R(s).irrigation,'public');
  assert.equal(s.coins,cash);
  assert.match(offer(s).title,/засухи/);
  const req=request(s);
  s=go(s,req);
  assert.equal(T(s).contracts[FOREST_ORDER].net,67);
  assert.equal(T(s).contracts[FOREST_ORDER].xp,14);
  assert.deepEqual(R(s).owned,{});
  no(s,switchWater('look'),switchWater('private'),req);
  s=tick(replay(s),3*shift);
  assert.equal(T(s).contracts[FOREST_ORDER].orderId,req.orderId);
  s=go(s,back);
  assert.equal(villageLacquer(s),undefined);
  no(s,deliver,{type:'FREE_ACCEPT',orderId:'job-ROOTLACQUER-0'});
  s=go(s,toForest,deliver);
  assert.deepEqual([s.coins-cash,s.xp-xp,count(s,'rootlacquer'),R(s).irrigation],[67,14,0,'paid']);
  no(s,deliver,req,cancel);
  assert.equal(forestSlot(s),'spent');
  s=go(s,back);
  no(s,{type:'FREE_ACCEPT',orderId:'job-ROOTLACQUER-0'});
  s=tick(replay(s),shift);
  assert.ok(villageLacquer(s));
  assert.equal(R(s).irrigation,null);
  replay(s);
});
test('A genuine old accepted village quote is not moved, repriced or doubled by the new board',()=>{
  let s=makeLacquerAtHome(load());
  const old=villageLacquer(s);
  assert.equal(old.proceeds,67);
  s=go(s,{type:'FREE_ACCEPT',orderId:old.id},toForest,...lookCanal,switchWater('public'));
  assert.equal(forestSlot(s),'accepted');
  assert.match(offer(s).text,/уже приняли в деревне/);
  assert.equal(request(s),undefined);
  s=go(s,back);
  assert.equal(villageLacquer(s).id,old.id);
  assert.equal(villageLacquer(s).proceeds,old.proceeds);
  s=go(s,{type:'FREE_SELL',orderId:old.id,target:old.target},toForest);
  assert.equal(forestSlot(s),'spent');
  assert.equal(request(s),undefined);
  s=tick(replay(s),shift);
  assert.ok(request(s));
  assert.equal(R(s).irrigation,'public');
  replay(s);
});
test('Private irrigation grants one future manually harvested root, paid slots and choice cannot both be collected',()=>{
  let s=go(prep(load()),...lookCanal,buy('plot'),rootPlant,switchWater('private')),coins=s.coins;
  assert.equal(R(s).bonusWater,true);
  assert.equal(request(s),undefined);
  no(s,switchWater('public'),switchWater('private'),deliver);
  s=go(tick(replay(s),150000),rootHarvest);
  assert.equal(count(s,'forestroot'),3);
  assert.equal(R(s).bonusWater,false);
  s=go(s,rootPlant);
  s=go(tick(s,150000),rootHarvest);
  assert.equal(count(s,'forestroot'),4);
  assert.equal(s.coins,coins);
  assert.equal(R(s).harvests,2);
  no(s,rootHarvest);
  replay(s);
});
test('The wrong plants and a missing spell cannot jump steps. Seeds reward is pollen OR a persistent bloom, at most once',()=>{
  let s=go(load(),toForest);
  no(s,checkSeed('bell'),checkSeed('life'),checkSeed('take'));
  s=go(s,checkSeed('look'));
  no(s,checkSeed('fern'),checkSeed('heather'),checkSeed('take'));
  s=go(s,checkSeed('bell'));
  no({...s,magic:{...s.magic,life:0}},checkSeed('life'));
  s=go(s,checkSeed('life'));
  const leaving=go(s,checkSeed('leave'));
  assert.equal(R(leaving).seedLegacy,true);
  assert.equal(count(leaving,'pollen'),count(s,'pollen'));
  no(leaving,checkSeed('take'),checkSeed('leave'));
  s=go(s,checkSeed('take'));
  assert.equal(count(s,'pollen'),count(leaving,'pollen')+1);
  assert.equal(R(s).seeds,'take');
  assert.equal(forestSlot(s),'spent');
  no(s,checkSeed('take'),checkSeed('leave'));
  s=tick(replay(s),shift);
  assert.equal(R(s).seeds,null);
  assert.equal(R(s).seedLegacy,false);
  const next=tick(replay(leaving),shift);
  assert.equal(R(next).seeds,null);
  assert.equal(R(next).seedLegacy,true);
});
test('Normal and sapphire nursery upgrades are alternatives; two plots and a finite helper respect mastery and the next manual harvest',()=>{
  let s=go(prep(load()),back,{type:'ECON_BANK',id:'1000'},...roadPath,...stationPath,backRoad,toForest,
    buy('house'),buy('plot'),buy('stall'),rootPlant);
  no(s,buy('plot2'),buy('gemplot2'),buy('gardener'));
  s=go(tick(s,150000),rootHarvest);
  const gems=s.sapphires;
  s=go(s,buy('gemplot2'),buy('gemhearth'),buy('gemshelf'),buy('gardener'));
  assert.equal(s.sapphires,gems-490);
  assert.equal(R(s).owned.plot2,true);
  assert.equal(forestView(s).offers.find(q=>q.id==='plot2').replacedBy,'gemplot2');
  no(s,buy('plot2'),buy('gemplot2'),buy('hearth'),buy('shelf'),buy('gardener'));
  s=gather(s,'forestroot');
  const help=forest('PLANT',{id:'plot',choice:'help'});
  const spare=forest('PLANT',{id:'plot2'});
  s=go(s,help,...lookCanal,switchWater('private'));
  no(s,{...spare,choice:'help'});
  const start=s.now;
  s=go(s,spare);
  assert.deepEqual([R(s).crop.at-start,R(s).crop2.at-start],[300000,150000]);
  s=tick(replay(s),300000);
  s=go(s,rootHarvest);
  assert.equal(R(s).bonusWater,true);
  const n=s.inventory.forestroot;
  s=go(s,forest('HARVEST',{id:'plot2'}));
  assert.equal(s.inventory.forestroot-n,3);
  assert.equal(R(s).bonusWater,false);
  s=go(s,mill,brew);
  assert.equal(R(s).brew.at-s.now,72000);
  replay(s);
});
test('Lacquer takes two demand servings. Normal personal sale is +50, hired seller +44, never an offline grant without stock',()=>{
  let s=go(makeLacquerAtHome(load()),tradeOpen,toForest,buy('stall'),transfer('STOCK','rootlacquer'));
  const target=T(s).resetAt;
  const before=s.coins;
  no(s,buy('seller'),forest('SERVE',{step:'0'}));
  s=tick(s,visitor,false);
  assert.equal(s.coins,before);
  s=tick(s,visitor,true);
  assert.deepEqual([R(s).sold,s.coins-before,T(s).demand],[1,50,16]);
  s=go(s,buy('seller'),back,toForest);
  const meta=forestView(s).sections.find(q=>q.id==='stall').rows.find(q=>q.id==='rootlacquer');
  assert.match(meta.text,/\+44 чистыми\. Спрос: 8/);
  const n=s.coins;
  s=tick(replay(s),target-s.now+10*shift);
  assert.equal(s.coins,n);
  assert.equal(R(s).sold,1);
});
test('Three physical outlets settle against the same 24-unit ledger, never three refreshes',()=>{
  let s=go(bottles(go(load(),tradeOpen),16),...roadPath,...stationPath,
    road('BUY',{id:'stall'}),road('STOCK',{item:'potion',choice:'one'}));
  s=tick(s,visitor,true);
  s=go(s,road('BUY',{id:'seller'}),road('STOCK',{item:'potion',choice:'all'}),
    backRoad,toForest,buy('stall'),transfer('STOCK','potion'));
  s=tick(s,visitor,true);
  s=go(s,buy('seller'),transfer('STOCK','potion','all'),back,trade('BUY',{id:'seller'}),
    trade('STOCK',{item:'potion',choice:'all'}));
  const reset=T(s).resetAt,profit=q=>T(q).net+roadWorks(q).net+R(q).net;
  s=tick(s,reset-s.now-1);
  assert.equal(T(s).demand,0);
  assert.equal(T(s).sold+roadWorks(s).sold+R(s).sold,6);
  assert.equal(profit(s),2*24+4*21);
  const cash=s.coins;
  s=tick(replay(s),40*shift);
  assert.equal(T(s).sold+roadWorks(s).sold+R(s).sold,16);
  assert.equal(profit(s),2*24+14*21);
  assert.equal(s.coins-cash,10*21);
  replay(s);
});
test('Shared Fedot has one live cargo only. A road parcel and later a forest parcel reach the original home chest',()=>{
  let s=go(bottles(go(load(),tradeOpen),8),...roadPath,...stationPath,
    road('BUY',{id:'house'}));
  if(Math.floor((s.now-T(s).openedAt)/shift)%2===1)s=tick(s,T(s).resetAt-s.now);
  const action=regionView(s).sections.find(h=>h.id==='contracts').rows.find(q=>q.id==='road').buttons[0].action;
  no(s,trade('CONTRACT',{id:'road'}),road('BUY',{id:'courier'}));
  s=go(s,action,road('DELIVER',{id:'road'}),road('BUY',{id:'courier'}),
    road('DEPOSIT',{item:'potion',choice:'one'}),road('SHIP',{item:'potion',choice:'one'}),
    backRoad,toForest,buy('house'),transfer('DEPOSIT','potion'));
  const oldChest=E(s).storage.chest.potion||0;
  no(s,transfer('SHIP','potion'));
  s=tick(replay(s),120000);
  assert.equal(E(s).storage.chest.potion,oldChest+1);
  assert.equal(roadWorks(s).cargo,null);
  assert.equal(R(s).stock.potion,1);
  s=go(s,transfer('SHIP','potion'),back,toRoad,road('DEPOSIT',{item:'potion',choice:'one'}));
  no(s,road('SHIP',{item:'potion',choice:'one'}));
  s=tick(replay(s),120000);
  assert.equal(E(s).storage.chest.potion,oldChest+2);
  assert.equal(R(s).shipments,1);
  assert.equal(roadWorks(s).stock.potion,1);
  replay(s);
});
