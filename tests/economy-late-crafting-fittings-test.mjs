import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadState, reduce, saveState } from '../src/economy/state.js';
import { freeBoard, freeRecipes, freeTradePrice } from '../src/economy/freeEconomy.js';
import { expandedGardenStatus, expansionShop, estateGemOffers } from '../src/economy/expansionEconomy.js';
import { tradeView, TRADE_TERMS } from '../src/economy/lateEconomy.js';
import { homeInventory } from '../src/economy/expansionInventory.js';
import { expansionSource, expansionStatus } from '../src/economy/expansionProgress.js';
import { artisanFormulas } from '../src/economy/recipeGrowth.js';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/economy-owl-7d7a535.json',import.meta.url)));
const load=(raw=fixture)=>loadState({getItem:()=>JSON.stringify(raw)},raw.now);
const E=s=>s.free.expansion;
const T=s=>E(s).trade;
const DAY=86400000;
function go(s,...events){
  for(const a of events){
    const r=reduce(s,a);
    assert.ok(r.ok,JSON.stringify(a)+' · '+r.message);
    s=r.state;
  }
  return s;
}
function no(s,...events){
  for(const a of events) {
    const r=reduce(s,a);
    assert.equal(r.ok,false,'Unexpected receipt '+JSON.stringify(a));
    assert.equal(r.state,s);
  }
}
function replay(s){
  const before=JSON.stringify(s);
  let raw;
  assert.ok(saveState(s,{setItem:(_,v)=>{raw=JSON.parse(v);}}));
  assert.deepEqual(load(raw),s);
  assert.equal(JSON.stringify(s),before);
  return s;
}
const count=(s,item)=>homeInventory(s)[item]||0;
const fixtureBrew=(s,kind)=>freeRecipes(s).find(q=>q.kind===kind);
const walk=(id,target)=>({type:'EXP_WALK',id,target});
const pick=(target,id)=>({type:'EXP_GATHER',target,id});
const solve=target=>(id,choice='inspect')=>({type:'EXP_PUZZLE',target,id,choice});
const pet=id=>({type:'EXP_FAMILIAR',id});
const trade=(suffix,extra={})=>({type:'TRADE_'+suffix,...extra});
const buy=id=>({type:'ECON_BUY',id});
const gem=id=>({type:'ECON_PREMIUM',id});
const hire=id=>trade('BUY',{id});
const tick=(s,ms)=>go(s,{type:'TICK',now:s.now+ms});
const plant=(item,target='bed')=>({type:'ECON_PLANT',item,target});
const plot=(s,id='bed')=>expandedGardenStatus(s).plots.find(p=>p.id===id);
const grow=(s,item,id)=>plot(s,id).plants.find(p=>p.id===item).ms;
const release=(s,target='bed')=>go(s,{type:'ECON_HARVEST',target,now:plot(s,target).crop.readyAt});
const resin={type:'CAST',spell:'fire',target:'resin1'};
const deposit=item=>({type:'STORE_DEPOSIT',item,choice:'all'});
const road=solve('road'),station=solve('station'),town=solve('town');
const roadVisit=[walk('village','road'),road('innkeeper','talk'),pet('veresk'),road('bridge-roots','life'),
  pet('owl'),road('wheel-track','astral'),...['bridge','pine','pine','pine','inn','inn'].map(k=>road('waystone-'+k,'turn')),
  road('driver','talk'),road('road-seal','astral'),walk('road','village')];
const stationVisit=[walk('village','road'),walk('road','station'),station('keeper','talk'),
  ...['west','center','east'].map(k=>station('sample-'+k,'life')),
  ...['west','center','east'].map(k=>station('valve-'+k,'turn')),
  station('dispatch'),station('workshop','talk'),walk('station','road'),walk('road','village')];
const townVisit=[walk('village','road'),walk('road','town'),town('fair-driver','talk'),
  town('vial','astral'),town('fair-stall','place'),town('fair-cart','place'),town('fair-lantern','place'),
  walk('town','road'),walk('road','village')];
const marsh=s=>go(s,walk('village','forest'),walk('forest','swamp'),
  {...pick('swamp','marshreed'),now:Math.max(s.now,expansionSource(s,'marshreed').readyAt)},
  {...pick('swamp','mistflower'),now:Math.max(s.now,expansionSource(s,'marshreed').readyAt,expansionSource(s,'mistflower').readyAt)},
  walk('swamp','forest'),walk('forest','village'));
const brew=(s,kind)=>{
  const prep=go(s,{type:'FREE_BREW',kind});
  return go(prep,{type:'COLLECT',now:prep.brewing.readyAt,orderId:prep.brewing.orderId});
};
const mint=s=>go(s,walk('village','road'),
  {...pick('road','mistmint'),now:Math.max(s.now,expansionSource(s,'mistmint').readyAt)},walk('road','village'));
const distill=(choice)=>trade('DISTILL',{choice});
const cellar=(choice)=>trade('CELLAR',{choice});

test('All five recipes have a visible purpose and no purchased-ingredient cash loop even at best legitimate yields',()=>{
  const idx=fixture.history.findIndex(a=>a.type==='EXPANSION_START');
  const start=load({...fixture,history:fixture.history.slice(0,idx+1)});
  assert.equal(freeRecipes(start).filter(r=>r.expandedChapter).length,5);
  for(const r of freeRecipes(start).filter(r=>r.expandedChapter)){
    assert.equal(r.unlocked,false,r.kind);
    assert.ok(r.lock&&r.useNote,r.kind);
    no(start,{type:'FREE_BREW',kind:r.kind});
  }
  const s=load();
  const discount={...s,free:{...s.free,expansion:{...E(s),economy:{...E(s).economy,
    upgrades:{...E(s).economy.upgrades,stocktable:true}}}}};
  const worth=(item,buy)=>freeTradePrice(discount,item,buy);
  const lowCost=id=>id==='rootpowder'?Math.min(worth(id,true),worth('forestroot',true)/2):
    id==='dewdrop'?(worth('mistmint',true)+worth('herb',true))/3:worth(id,true);
  for(const q of artisanFormulas){
    const recipe=fixtureBrew(s,q.kind);
    const orderPayout=q.gross-q.fee+(q.contract?0:5); // existing facade bonus, if installed
    const ingredientsCost=Object.entries(q.needs).reduce((sum,[id,n])=>sum+lowCost(id)*n,0);
    assert.ok(orderPayout<ingredientsCost,[q.kind,orderPayout,ingredientsCost]);
    assert.ok(recipe.pay>0);
    assert.equal(freeTradePrice(s,q.product,false),0);
    assert.equal(q.needs.rare,undefined);
    assert.equal(freeBoard(s).some(o=>o.kind===q.kind),!q.contract&&recipe.unlocked);
  }
  assert.equal(expansionStatus(s).day,3);
  assert.deepEqual([s.coins,s.sapphires,s.orders,s.xp],[fixture.coins,fixture.sapphires,fixture.orders,fixture.xp]);
  replay(s);
});

test('Seedrack costs one ground root, affects new specialty planting only, leaves original crop/XP unchanged',()=>{
  let s=go(load(),plant('lunarflower'));
  const [before,cash,material]=[s.crop,s.coins,s.inventory.rootpowder];
  assert.equal(grow(s,'lunarflower'),120000);
  assert.equal(grow(s,'herb'),90000);
  s=go(s,deposit('rootpowder'),buy('seedrack'));
  assert.equal(s.coins,cash-85);
  assert.equal(count(s,'rootpowder'),material-1);
  assert.deepEqual(s.crop,before);
  assert.equal(grow(s,'forestroot'),112500);
  assert.equal(grow(s,'herb'),90000);
  no(s,buy('seedrack'));
  s=go(release(s),plant('lunarflower'));
  assert.equal(s.crop.readyAt-s.crop.plantedAt,90000);
  replay(s);
});

test('Runeburner adds a real discount to new special brew times, never old regional recipes or active pots',()=>{
  let s=marsh(go(load(),...roadVisit,buy('alchemy'),walk('village','forest'),
    pick('forest','pollen'),walk('forest','village')));
  const r=fixtureBrew(s,'REEDWAX'),oldR=fixtureBrew(s,'R');
  assert.equal(r.ms,68000);
  s=go(s,{type:'FREE_BREW',kind:r.kind});
  const task=s.brewing,coins=s.coins,powder=count(s,'rootpowder'),pollen=count(s,'pollen');
  s=go(s,buy('runeburner'));
  assert.deepEqual(s.brewing,task);
  assert.equal(s.coins,coins-125);
  assert.equal(count(s,'rootpowder'),powder-1);
  assert.equal(count(s,'pollen'),pollen-1);
  assert.equal(fixtureBrew(s,'REEDWAX').ms,57800);
  assert.equal(fixtureBrew(s,'R').ms,oldR.ms);
  no(s,buy('runeburner'));
  replay(s);
  assert.ok(expansionShop(s).offers.find(q=>q.id==='runeburner').owned);
});

test('Earned or demo-credit sapphires buy useful greenhouse trays after both ordinary projects',()=>{
  let s=go(load(),...roadVisit,...stationVisit);
  no(s,gem('glassseedbed'));
  s=go(s,buy('bed2'),buy('land'),buy('greenhouse'));
  s=tick(s,60000);
  no(s,gem('glassseedbed'));
  assert.match(estateGemOffers(s).find(q=>q.id==='glassseedbed').reason,/кассету/);
  s=go(s,buy('seedrack'),plant('lunarflower','greenhouse'));
  const ready=plot(s,'greenhouse').crop, herb=plot(s,'greenhouse').plants.find(p=>p.id==='herb');
  assert.equal(ready.readyAt-ready.plantedAt,72000);
  no(s,gem('glassseedbed'));
  assert.match(estateGemOffers(s).find(q=>q.id==='glassseedbed').reason,/сапфиров/);
  const twoPaths=[
    // The test bank grants only local gems; no purchase receipt is needed for the story.
    go(s,{type:'ECON_BANK',id:'100'}),
    Array.from({length:14}).reduce((a,_,i)=>go(a,{type:'DAILY',now:a.now+(i?DAY:0)}),s),
  ];
  for (const funded of twoPaths) {
    const wallet=funded.sapphires;
    let a=go(funded,gem('glassseedbed'));
    assert.equal(a.sapphires,wallet-150);
    assert.deepEqual(plot(a,'greenhouse').crop,ready);
    assert.equal(plot(a,'greenhouse').yield,2);
    assert.equal(plot(a,'greenhouse').plants.find(p=>p.id==='herb').yield,herb.yield);
    assert.equal(plot(a,'greenhouse').plants.find(p=>p.id==='lunarflower').yield,3);
    assert.equal(plot(a).plants.find(p=>p.id==='lunarflower').yield,2);
    no(a,gem('glassseedbed'));
    a=go(a,{type:'ECON_HARVEST',target:'greenhouse',now:Math.max(a.now,ready.readyAt)});
    a=go(a,plant('lunarflower','greenhouse'));
    assert.equal(plot(a,'greenhouse').crop.glass,true);
    const held=count(a,'lunarflower');
    a=release(a,'greenhouse');
    assert.equal(count(a,'lunarflower'),held+3);
    replay(a);
  }
});
test('Oil and wax pay for workshop fittings. Neither active timers nor yields silently change',()=>{
  let s=go(load(),trade('OPEN'),...roadVisit,...stationVisit,...townVisit);
  no(s,hire('herbarium'),hire('insulatedcellar'),hire('sortingtray'));
  s=marsh(go(s,hire('still'),hire('cellar'),plant('lunarflower'),resin));
  s=go(s,{type:'ECON_HARVEST',target:'bed',now:Math.max(s.now,s.crop.readyAt)});
  s=mint(s);
  s=brew(s,'MINTOIL');
  s=brew(s,'ROOTLACQUER');
  s=brew(s,'REEDWAX');
  // Consume the workshop inputs from bag or chest, not on both the upgrade and a sale.
  s=go(s,deposit('mintoil'),deposit('reedwax'));
  s=go(mint(s),{type:'GATHER',id:'herb2'},distill('start'));
  const at1=T(s).distill[0].at;
  assert.equal(at1-s.now,60000);
  const money=s.coins;
  s=go(s,hire('herbarium'));
  assert.equal(s.coins,money-135);
  assert.deepEqual(T(s).distill,[{at:at1,n:1}]);
  assert.equal(count(s,'mintoil'),0);
  no(s,hire('herbarium'),trade('CONTRACT',{id:'mint-lamp'}));
  s=go(s,{...distill('take'),now:at1},cellar('start'));
  const end=T(s).cellarAt;
  assert.equal(end-s.now,120000);
  no(s,hire('insulatedcellar')); // the earlier projects leave a shortfall
  s=go(s,trade('CONTRACT',{id:'special'}),trade('DELIVER',{id:'special'}),hire('insulatedcellar'));
  assert.equal(s.coins,money-260+70);
  assert.equal(T(s).cellarAt,end);
  assert.equal(count(s,'reedwax'),0);
  no(s,hire('insulatedcellar'),cellar('take'));
  s=go(mint(s),{type:'GATHER',id:'herb3'},distill('start'));
  const at2=T(s).distill[0].at;
  assert.equal(at2-s.now,48000);
  s=go(s,{...distill('take'),now:at2},cellar('take'),cellar('start'));
  assert.equal(T(s).cellarAt-s.now,90000);
  s=go(s,{...cellar('take'),now:T(s).cellarAt});
  assert.equal(count(s,'dewdrop'),0);
  assert.equal(count(s,'reservewine'),2);
  no(s,cellar('take'));
  // Preserve old payouts as well as the new upgrades.
  s=go(s,trade('CONTRACT',{id:'mature'}),trade('DELIVER',{id:'mature'}));
  assert.equal(s.coins,money-260+70+68);
  no(s,trade('DELIVER',{id:'mature'}));
  replay(s);
});

test('Enchanted storage is a finite +4 buffer, not a second production line or sale; no premium is necessary',()=>{
  let s=go(load(),trade('OPEN'),...roadVisit,...stationVisit,...townVisit,trade('PRICE',{choice:'low'}));
  const readBin=s=>tradeView(s).sections.find(t=>t.id==='line').rows.find(t=>t.id==='bin').text;
  assert.match(readBin(s),/Настои 0\/10/);
  assert.equal(tradeView(s).demand,TRADE_TERMS.demand);
  no(s,hire('sortingtray'));
  s=brew(s,'ROOTLACQUER');
  no(s,hire('sortingtray'));
  // 5 old gems + 80 for six episodes = 85; two free 7-day streaks
  // are sufficient to buy the same permanent fitting as the test bank.
  for(let i=0;i<14;i++)s=go(s,{type:'DAILY',now:s.now+(i?DAY:0)});
  assert.ok(s.sapphires>=190);
  const [wallet,coin]=[s.sapphires,s.coins];
  s=go(s,hire('sortingtray'));
  assert.equal(s.sapphires,wallet-190);
  assert.equal(s.coins,coin);
  assert.equal(count(s,'rootlacquer'),0);
  assert.match(readBin(s),/Настои 0\/14/);
  assert.equal(T(s).line,null);
  assert.equal(T(s).sold,0);
  assert.equal(tradeView(s).demand,TRADE_TERMS.demand);
  no(s,hire('sortingtray'),trade('TAKE'));
  replay(s);
});

