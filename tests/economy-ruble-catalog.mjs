import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initialState, reduce, loadState, saveState } from '../src/economy/state.js';
import { rubleCatalog } from '../src/economy/rubleCatalog.js';
import { storageStatus } from '../src/economy/expansionInventory.js';
import { freeSource } from '../src/economy/freeEconomy.js';
import { tradeView } from '../src/economy/lateEconomy.js';
import { regionView } from '../src/economy/regionalEconomy.js';

const diary = name => JSON.parse(readFileSync(new URL('./fixtures/economy-'+name+'.json',import.meta.url)));
const load = raw => loadState({getItem:()=>JSON.stringify(raw)},raw.now);
const estate = () => load(diary('estate-6a6898e'));
const forest = () => load(diary('forest-bb89b61'));
const exp=s=>s.free.expansion;
const buy=(id,choice)=>({type:'ECON_RUBLE',id,choice});
const walk=(id,target)=>({type:'EXP_WALK',id,target});
const grove=walk('village','forest'),back=walk('forest','village'),road=walk('village','road'),bog=walk('forest','swamp');
const upgrade=id=>({type:'ECON_BUY',id});
const offer=(s,id)=>rubleCatalog(s).find(q=>q.id===id);
const tick=(s,ms)=>go(s,{type:'TICK',now:s.now+ms});
const loc=(type,item,choice='one')=>({type:'REGION_'+type,item,choice});
const swamp=(type,id)=>({type:'REGION_'+type,target:'swamp',id});
const seller={type:'TRADE_BUY',id:'seller'};
const gather=(s,target,id)=>go(s,{type:'EXP_GATHER',target,id,now:Math.max(s.now,exp(s).nodes[id]||0)});
function go(s,...actions) {
  for(const a of actions){
    const old=structuredClone(s);
    const r=reduce(s,a);
    assert.ok(r.ok,JSON.stringify(a)+' · '+r.message);
    assert.deepEqual(s,old,'state mutated');
    if(a.type==='ECON_RUBLE'){
      assert.deepEqual([r.state.coins,r.state.sapphires,r.state.xp],[s.coins,s.sapphires,s.xp]);
      assert.equal(offer(r.state,a.id).owned,true);
      assert.match(r.message,/0 ₽/);
      no(r.state,a);
    }
    s=r.state;
  }
  return s;
}
function no(s,...actions) {
  for(const a of actions) {
    const r=reduce(s,a);
    assert.equal(r.ok,false,'unexpected success: '+JSON.stringify(a));
    assert.equal(r.state,s);
  }
}
function replay(s) {
  let raw;
  assert.ok(saveState(s,{setItem:(_,json)=>{raw=JSON.parse(json);}}),'diary must replay');
  const copy=load(raw);
  assert.deepEqual(copy,s);
  return copy;
}

test('20 fixed ruble SKUs, local only, after rescuing the robin; forged payloads cannot buy locked goods',()=>{
  const base=initialState(0);
  assert.deepEqual(rubleCatalog(base),[]);
  no(base,buy('bag'),buy('salamander'));
  const early=diary('estate-6a6898e');
  early.history=early.history.slice(0,early.history.findIndex(a=>a.type==='FREE_START')+1);
  const old=load(early);
  no(old,buy('bag'));
  const s=go(old,{type:'EXPANSION_START'}),rows=rubleCatalog(s);
  assert.equal(new Set(rows.map(r=>r.id)).size,20);
  assert.deepEqual(rows.map(q=>q.price),[50,50,50,90,150,250,320,450,650,500,1500,3000,100,190,290,490,690,890,1190,1490]);
  assert.ok(rows.every(q=>q.currency==='ruble'));
  assert.deepEqual(rows.filter(q=>q.available).map(q=>q.id),['bag','knife','roadPack']);
  for(const q of rows.filter(r=>!r.available)) {
    assert.ok(q.reason);
    no(s,buy(q.id));
  }
  no(s,buy('__proto__'),buy('constructor'),buy('50'),buy('toString'),buy('bag','knife'),
    {...buy('bag'),item:'floor'},buy('roadPack'),buy('roadPack','bag,bag'),buy('roadPack','bag,floor'),
    buy('roadPack','bag,knife,dragon'),buy('roadPack','__proto__,knife'),buy('roadPack','dragon,knife'));
  const after=replay(go(s,{...buy('roadPack','knife,bag'),price:-1,sapphires:5000,coins:99,grants:['dragon']}));
  assert.deepEqual(after.rubleOwned,{roadPack:true,knife:true,bag:true});
  assert.deepEqual(after.rublePrices,{roadPack:90});
  assert.equal(storageStatus(after).bagLimit,60);
  no(after,buy('knife'),buy('bag'),buy('roadPack','knife,floor'));
  assert.equal(load({...after,rubleOwned:{dragon:true},rublePrices:{roadPack:1}}).rublePrices.roadPack,90);
});

test('Starter bundle respects prior purchases; knife gives one ordinary mushroom per brewing cycle',()=>{
  const s=go(estate(),buy('bag'));
  assert.equal(offer(s,'roadPack').available,false);
  const repaired=go(s,upgrade('floor'));
  no(repaired,buy('roadPack','bag,floor'));
  assert.deepEqual(offer(repaired,'roadPack').choices,['knife','floor']);
  let next=go(repaired,buy('roadPack','knife,floor'));
  assert.equal(exp(next).economy.upgrades.gemfloor,true);
  no(next,buy('floor'),buy('knife'),{type:'ECON_PREMIUM',id:'gemfloor'},{type:'FREE_PREMIUM',id:'knife'});
  const before=next.inventory.mushroom;
  const pick=(u,id)=>go(u,{type:'GATHER',id,now:Math.max(u.now,freeSource(u,id).readyAt)});
  next=pick(pick(next,'mushroom1'),'mushroom2');
  assert.equal(next.inventory.mushroom,before+3);
  assert.equal(freeSource(next,'rare').amount,1,'no rare duplicate');
  next=go(next,{type:'FREE_BREW',kind:'P'});
  assert.equal(freeSource(next,'mushroom3').amount,2);
  replay(next);
});

test('Legacy paid upgrades and familiar demo licenses are recognized without repeat charges or forced selection',()=>{
  let s=go(estate(),{type:'ECON_BANK',id:'500'},{type:'FREE_PREMIUM',id:'knife'},
    {type:'STORE_EXPAND',id:'bag',step:'1'},upgrade('floor'),{type:'ECON_PREMIUM',id:'gemfloor'},
    {type:'PET_DEMO',id:'dragon'});
  assert.equal(s.rubleOwned,undefined);
  for(const id of ['bag','knife','floor','dragon']){
    assert.ok(offer(s,id).owned);no(s,buy(id));
  }
  assert.ok(offer(s,'roadPack').obsolete);
  const active=exp(s).active;
  s=replay(go(s,buy('griffin'),buy('salamander'),{type:'STORE_EXPAND',id:'bag',step:'2'}));
  assert.equal(exp(s).active,active);
  assert.equal(storageStatus(s).bagLimit,70);
  no(s,{type:'PET_DEMO',id:'griffin'},buy('bag'));
  replay(go(estate(),buy('dragon')));
});

test('Home packs require actual harvest, seller opening, and completed construction, with supplies granted once',()=>{
  let s=go(estate(),buy('firstBrew'),buy('greenCorner'),buy('runeBed'));
  assert.equal(s.packFixtures.vials,5);
  assert.equal(s.packFixtures.seeds,4);
  assert.ok(exp(s).economy.plots.runeBed && exp(s).economy.plots.seedA && exp(s).economy.plots.seedB);
  no(s,buy('marketStall'),buy('luxuryHome'),buy('masterGreenhouse'));
  s=go(s,{type:'TRADE_OPEN'},buy('marketStall'),upgrade('floor'),buy('floor'),buy('warmHome'),
    upgrade('window'),upgrade('roof'));
  assert.equal(exp(s).trade.vials,6);
  no(s,buy('luxuryHome'));
  replay(go(tick(s,30000),buy('luxuryHome')));
  const building=go(estate(),upgrade('bed2'),upgrade('land'),upgrade('greenhouse'));
  no(building,buy('masterGreenhouse'));
  const finished=replay(go(tick(building,60000),buy('masterGreenhouse')));
  assert.ok(exp(finished).economy.plots.glassTray);
});

test('Forest canopy is a real second growing spot after first harvest, not a third chargeable version',()=>{
  let s=gather(go(estate(),grove),'forest','forestroot');
  s=gather(go(s,back,upgrade('seeds'),grove),'forest','forestroot');
  const plot=(type,id='plot')=>({type:'REGION_'+type,target:'forest',id});
  s=go(s,plot('BUY'),plot('PLANT'));
  no(s,buy('forestPack'));
  s=go(tick(s,150000),plot('HARVEST'),buy('forestPack'),plot('PLANT'),plot('PLANT','plot2'));
  assert.ok(exp(s).forestRegion.crop && exp(s).forestRegion.crop2);
  no(s,plot('BUY','plot2'),plot('BUY','gemplot2'));
  replay(s);
});

test('Only missing wax fittings can be bought; one package works with zero or one previously installed',()=>{
  let s=gather(go(estate(),grove,bog),'swamp','mistflower');
  s=go(s,swamp('BUY','house'),swamp('BUY','plot'),swamp('BREW'));
  no(s,buy('waxPack'),buy('dockWarehouse'));
  s=go(tick(s,80000),swamp('COLLECT'),{type:'ECON_BANK',id:'500'});
  for(const [prior,price] of [[null,320],['gemhearth',150],['gemglass',190]]) {
    const base=prior?go(s,swamp('BUY',prior)):s;
    assert.equal(offer(base,'waxPack').price,price);
    const done=replay(go(base,buy('waxPack')));
    assert.equal(done.rublePrices.waxPack,price);
    const own=exp(done).swampRegion.owned;
    assert.ok(own.hearth&&own.glass);
    no(done,swamp('BUY','hearth'),swamp('BUY','glass'),swamp('BUY','gemhearth'),swamp('BUY','gemglass'));
  }
  const both=go(s,swamp('BUY','gemglass'),swamp('BUY','gemhearth'));
  no(both,buy('waxPack'));
});

function firstRoute() {
  const prep=go(forest(),back,seller,road,loc('SHIP','dust'));
  no(prep,buy('carrier'),buy('guild'));
  return tick(prep,120000);
}
test('Real courier delivery opens the mixed trailer; both goods wait on the wagon if the chest is full',()=>{
  const base=firstRoute();
  const hitch=loc('TRAILER','mushroom','on'),send={...loc('SHIP','herb','all'),id:'mushroom'};
  const single=go(base,buy('carrier'));
  no(single,buy('guild'));
  let s=go(base,buy('guild'),loc('DEPOSIT','herb','all'),loc('DEPOSIT','mushroom','all'));
  assert.ok(s.rubleOwned.carrier && exp(s).trade.owned.clerk);
  no(s,buy('clerk'),buy('carrier'),send);
  s=go(s,hitch);
  no(s,hitch,loc('SHIP','herb'),{...send,item:'mushroom'},{...send,id:'dust'});
  s=replay(go(s,send));
  assert.match(regionView(s).sections.find(q=>q.id==='stock').rows.find(q=>q.id==='cargo').title,/× 4.*× 2/);
  const r=exp(s).regional;
  assert.deepEqual(r.stock,{});
  assert.deepEqual(r.cargo.trailer,{item:'mushroom',n:2});
  const full=structuredClone(s);
  const space=storageStatus(full).chestLimit-storageStatus(full).chestUsed;
  exp(full).storage.chest.herb=space-4;
  const blocked=tick(full,120000);
  assert.ok(exp(blocked).regional.cargo);
  assert.deepEqual(exp(blocked).storage.chest,exp(full).storage.chest);
  s=replay(tick(tick(s,119999),1));
  assert.equal(exp(s).regional.shipments,2);
  assert.deepEqual(exp(s).storage.chest,{dust:1,herb:4,mushroom:2});
  s=go(s,walk('road','village'),grove,bog,swamp('BUY','house'),buy('dockWarehouse'));
  assert.deepEqual(exp(s).swampRegion.crates,{local:{},freight:{}});
  replay(s);
});

test('Clerk price bounds affect real sales, retain the shared demand and allow returning to manual pricing',()=>{
  let s=go(forest(),back);
  const rule=choice=>({type:'TRADE_RULE',choice});
  no(s,buy('clerk'),rule('upper'));
  s=go(s,seller,buy('clerk'),{type:'FREE_BREW',kind:'P'});
  no(s,buy('guild'),rule('lower'));
  s=go(s,{type:'COLLECT',now:s.brewing.readyAt,orderId:s.brewing.orderId},
    {type:'TRADE_STOCK',item:'potion',choice:'one'},rule('on'));
  assert.equal(tradeView(s).price,'high');
  const bounded=go(s,rule('lower'));
  assert.equal(tradeView(bounded).price,'normal');
  no(bounded,rule('lower'),rule('anything'));
  const sold=replay(tick(bounded,45000));
  assert.equal(exp(sold).trade.last.price,'normal');
  assert.equal(exp(sold).trade.last.commission,3);
  assert.equal(exp(sold).trade.demand,exp(bounded).trade.demand-4);
  assert.equal(sold.coins-bounded.coins,21);
  const low=structuredClone(s);
  exp(low).trade.stock.potion=8;
  assert.equal(tradeView(low).price,'low');
  assert.equal(tradeView(go(low,rule('upper'))).price,'normal');
  s=go(s,rule('upper'),{type:'TRADE_PRICE',choice:'low'});
  no(s,rule('full'));
  assert.equal(tradeView(s).price,'low');
  replay(s);
});
