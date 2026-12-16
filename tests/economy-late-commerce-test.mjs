// The wallet variants (0, 280) are stress inputs, not saved wallet edits.
// The 492 path is a real v14 browser journal replayed end-to-end.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dailyStatus, loadState, reduce, saveState } from '../src/economy/state.js';
import { freeSource } from '../src/economy/freeEconomy.js';
import { homeInventory } from '../src/economy/expansionInventory.js';
import { tradeView, TRADE_TERMS } from '../src/economy/lateEconomy.js';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/economy-estate-6a6898e.json',import.meta.url)));
const load=(raw=fixture,at=raw.now)=>loadState({getItem:()=>JSON.stringify(raw)},at);
const exp=s=>s.free.expansion;
const shop=s=>exp(s).trade;
const offer=(s,id)=>tradeView(s).offers.find(q=>q.id===id);
const go=(s,...events)=>{
  for (const a of events){
    const r=reduce(s,a);
    assert.ok(r.ok,JSON.stringify(a)+' · '+r.message);
    s=r.state;
  }
  return s;
};
const no=(s,...events)=>{
  for(const a of events){
    const original=JSON.stringify(s),r=reduce(s,a);
    assert.equal(r.ok,false,'Unexpected receipt: '+JSON.stringify(a));
    assert.equal(r.state,s);
    assert.equal(JSON.stringify(s),original);
  }
  return s;
};
const replay=s=>{
  let saved;
  assert.ok(saveState(s,{setItem:(k,v)=>{saved=JSON.parse(v);}}));
  const recovered=load(saved);
  assert.deepEqual(recovered,s);
  return recovered;
};
const DAY=86400000;
const tick=(s,ms,active=false)=>go(s,{type:'TICK',now:s.now+ms,active});
const A=(suffix,props={})=>({type:'TRADE_'+suffix,...props});
const open=A('OPEN');
const buy=id=>A('BUY',{id});
const price=choice=>A('PRICE',{choice});
const stock=(choice='all',item='potion')=>A('STOCK',{choice,item});
const reserve=id=>A('CONTRACT',{id});
const deliver=id=>A('DELIVER',{id});
const equip=(id,choice='equip')=>A('EQUIP',{id,choice});
const duty=choice=>A('DUTY',{choice});
const stand=(id,target)=>({type:'EXP_WALK',id,target});
const puzzle=target=>(id,choice='inspect')=>({type:'EXP_PUZZLE',target,id,choice});
const pets=id=>({type:'EXP_FAMILIAR',id});
const wild=(target,id)=>({type:'EXP_GATHER',target,id});
const road=puzzle('road'), station=puzzle('station'),town=puzzle('town');
const gate=stand('village','road'),back=stand('road','village');
const trek=stand('road','station'),returnTrip=stand('station','road');
const city=stand('road','town'),leave=stand('town','road');
const day4=[gate,road('innkeeper','talk'),pets('veresk'),road('bridge-roots','life'),back];
const day5=[gate,pets('owl'),road('wheel-track','astral'),...['bridge','pine','pine','pine','inn','inn']
  .map(k=>road('waystone-'+k,'turn')),road('driver','talk'),road('road-seal','astral'),back];
const day6=[gate,trek,station('keeper','talk'),...['west','center','east'].map(k=>station('sample-'+k,'life')),
  ...['west','center','east'].map(k=>station('valve-'+k,'turn')),returnTrip,back];
const day7=[gate,trek,station('dispatch'),station('workshop','talk'),returnTrip,back];
const day8=[gate,city,town('fair-driver','talk'),town('vial','astral'),leave,back];
const day9=[gate,city,town('fair-stall','place'),town('fair-cart','place'),town('fair-lantern','place'),leave,back];
const day10=[gate,city,town('apothecary','talk'),town('council'),leave,back];
const story=[...day4,...day5,...day6,...day7,...day8,...day9,...day10];
function gather(s,k,n){
  while((s.inventory[k]||0)<n){
    const src=Array.from({length:k==='herb'?5:6},(_,i)=>freeSource(s,k+(i+1)))
      .filter(q=>!q.locked).sort((a,b)=>a.readyAt-b.readyAt)[0];
    s=go(s,{type:'GATHER',id:src.id,now:Math.max(s.now,src.readyAt)});
  }
  return s;
}
function brew(s,kind='P'){
  if(kind==='P')s=gather(gather(s,'herb',2),'mushroom',2);
  s=go(s,{type:'FREE_BREW',kind});
  return go(s,{type:'COLLECT',now:s.brewing.readyAt,orderId:s.brewing.orderId});
}
function bottles(s,n){
  while(s.inventory.potion<n)s=brew(s);
  return s;
}
function practice(s){
  s=gather(s,'mushroom',1);
  s=go(s,{type:'PLANT'},A('LOG',{choice:'plant'}));
  s=tick(s,90000);
  return go(s,{type:'HARVEST'},A('LOG',{choice:'harvest'}));
}
function sign(s){
  const ritual=station('kryazh','ritual');
  return go(s,stand('village','forest'),wild('forest','forestroot'),stand('forest','village'),gate,
    wild('road','mistmint'),trek,ritual,station('kryazh-lock','turn'),ritual,returnTrip,back);
}
function shops(s,n,staff,order){
  const volume=order==='road'?4:order==='town'?6:0;
  s=bottles(s,n+volume);
  const t=shop(s),tariff=staff?'normal':'high';
  if(t.duty!==staff)s=go(s,duty(staff?'on':'off'));
  if(shop(s).price!==tariff)s=go(s,price(tariff));
  s=tick(s,shop(s).resetAt-s.now);
  if(order)s=go(s,reserve(order),deliver(order));
  assert.equal(s.inventory.potion,n);
  s=go(s,stock());
  assert.equal(s.inventory.potion,0);
  for(let i=0;i<n;i++)s=tick(s,TRADE_TERMS.visitor,!staff);
  assert.equal(shop(s).stock.potion,0);
  return s;
}
function special(s){
  s=go(s,stand('village','forest'),wild('forest','forestroot'),wild('forest','pollen'),stand('forest','village'));
  s=brew(gather(s,'herb',1),'R');
  return go(s,reserve('special'),deliver('special'));
}

test('v14 replay preserves old grants, not an automatic gift; new confirmed days use the 75 calendar',()=>{
  const base=load(),days=[3,4,5,6,8,10,14];
  const old={...fixture,now:fixture.now+6*DAY,history:[...fixture.history,...days.map((_,i)=>({type:'DAILY',rules:'walk1',now:fixture.now+i*DAY}))]};
  const legacy=replay(load(old));
  assert.equal(legacy.sapphires,base.sapphires+50);
  no(legacy,{type:'DAILY'});
  const next=go(legacy,{type:'DAILY',now:legacy.now+DAY});
  assert.equal(next.sapphires,base.sapphires+54);
  assert.equal(next.history.at(-1).step,'trade75');
  const mixed=load({...old,now:fixture.now+2*DAY,history:old.history.slice(0,-4)});
  const live=go(mixed,{type:'DAILY',now:mixed.now+DAY});
  assert.equal(replay(live).sapphires,mixed.sapphires+10);
  let s=base;
  for(let i=0;i<30;i++){
    s=go(s,{type:'DAILY',now:base.now+i*DAY});
    no(s,{type:'DAILY'});
    if(i===6)assert.equal(s.sapphires,base.sapphires+75);
  }
  assert.equal(s.sapphires,base.sapphires+310);
  assert.equal(dailyStatus(s,s.now+2*DAY).reward,4);
  assert.equal(replay(go(s,{type:'DAILY',now:s.now+2*DAY})).sapphires,s.sapphires+4);
});
test('Opening, accepted orders, personal active time, price changes and an offline break conserve stock',()=>{
  const initial=load(),s=go(initial,open);
  assert.equal(s.coins,492);assert.equal(s.sapphires,5);
  assert.equal(s.inventory.herb-initial.inventory.herb,2);assert.equal(s.inventory.mushroom-initial.inventory.mushroom,2);
  no(s,open,buy('seller'),buy('clerk'),buy('apprentice'),buy('gardener'),buy('gemstill'),A('LINE'),stock(),A('SERVE'));
  no(go(s,gate),open,buy('log'),price('low'),A('LOG',{choice:'plant'}));
  const pending=go(s,{type:'FREE_ACCEPT',orderId:'job-P-3'});
  let p=go(bottles(pending,4),stock(),price('low'));
  const due=shop(p).nextAt;
  no(p,reserve('small'),stock('one'),{type:'FREE_SELL',orderId:'job-P-3',target:'goran'});
  p=tick(p,25000,true);p=go(p,price('normal'),price('high'));
  assert.equal(shop(p).nextAt,due);
  p=tick(p,20000,true);
  assert.deepEqual([p.coins,shop(p).demand,shop(p).sold,shop(p).stock.potion],[522,18,1,3]);
  p=load(replay(p),p.now+24*DAY);
  assert.equal(shop(p).sold,1);
  assert.equal(shop(p).demand,24);
  p=tick(p,44999,true);
  assert.equal(shop(p).sold,1);
  p=go(p,price('low'));p=tick(p,1,true);
  assert.equal(shop(p).net,48);
  p=go(p,A('UNSTOCK',{item:'potion'}),reserve('small'));
  no(p,reserve('small'),stock(),deliver('road'));
  p=go(p,A('CANCEL',{id:'small'}));
  assert.equal(p.inventory.potion,2);
  p=go(p,reserve('small'),deliver('small'));
  no(p,deliver('small'),reserve('small'));
  assert.equal(shop(p).contractsNet,40);
  replay(p);
});
test('Three price tiers, single shared demand, staff commission and long bounded settlement',()=>{
  const start=go(load(),open,...day4,...day5);
  for(const staffed of [false,true])for(const [rate,limit,net,fee] of [['low',8,18,2],['normal',6,24,3],['high',4,30,4]]){
    let s=staffed?go(start,buy('seller')):start;
    if(rate!=='normal')s=go(s,price(rate));
    const b=s.coins;
    s=go(bottles(s,8),stock());
    for(let i=0;i<8;i++)s=tick(s,45000,true);
    assert.deepEqual([shop(s).demand,shop(s).sold,s.coins-b,shop(s).commission],[0,limit,(net-(staffed?fee:0))*limit,staffed?fee*limit:0]);
    s=go(s,price(rate==='low'?'high':'low'));s=tick(s,45000,true);
    assert.equal(shop(s).sold,limit);
    const later=load(replay(s),s.now+3600*DAY);
    assert.equal(shop(later).sold,staffed?8:limit);
    assert.deepEqual(replay(later),later);
    assert.equal(load(later,later.now+DAY).coins,later.coins);
  }
  let s=go(bottles(start,8),stock(),price('high'));
  s=tick(s,45000,true);s=go(s,price('low'));s=tick(s,45000,true);
  s=go(s,price('normal'));s=tick(s,45000,true);
  assert.equal(shop(s).demand,24-6-3-4);
  assert.equal(shop(s).net,30+18+24);
  // Only 5 demand remains: the visitor pauses at high price but continues
  // with the same progress when a cheaper price is selected again.
  s=tick(go(s,price('high')),45000,true);
  assert.equal(shop(s).demand,5);
  s=tick(go(s,price('normal')),25000,true);
  s=tick(go(s,price('high')),25000,true);
  assert.equal(shop(s).sold,4);
  s=tick(go(s,price('normal')),19999,true);
  assert.equal(shop(s).sold,4);
  s=tick(s,1,true);
  assert.equal(shop(s).sold,5);
  assert.equal(shop(s).demand,1);
  replay(s);
});

test('Seven episodes: zero-coin stress, 280 budget, 492 genuine receipt path, premium replacement path',()=>{
  const base=load();
  for(const [initial,premium] of [[0,false],[280,false],[492,false],[280,true]]){
    const stress=initial===0;
    let s=go(stress?{...base,coins:0,bed:null,free:{...base.free,upgrades:{...base.free.upgrades,bed:false}}}:{...base,coins:initial},open);
    const balances=[];
    if(premium)s=go(s,{type:'ECON_BANK',id:'1000'});
    s=shops(go(s,...day4),stress?2:4,false);
    if(stress)s=go(s,{type:'PLACE',valid:true,position:{x:1185,y:4714}});
    else s=practice(go(s,buy(premium?'gemlog':'log'),buy('shelf')));
    balances.push(s.coins);
    s=shops(go(s,...day5),stress?2:4,false,stress?null:'road');
    if(stress)s=practice(go(s,buy('log')));
    else s=go(s,buy(premium?'clerk':'seller'));
    balances.push(s.coins);
    s=shops(go(s,...day6),stress?2:4,false);
    s=go(s,buy(stress?'seller':'gardener'));
    balances.push(s.coins);
    s=shops(go(s,...day7),stress?4:6,true);
    if(stress)s=go(s,buy('gardener'));
    else s=sign(go(s,buy(premium?'gemstill':'still')));
    balances.push(s.coins);
    s=shops(go(s,...day8),stress?4:6,true);
    if(!stress)s=special(s);
    s=go(s,buy(premium?'alchemist':'apprentice'));
    balances.push(s.coins);
    s=shops(go(s,...day9),stress?4:6,true,stress?null:'road');
    s=go(s,buy(stress?'still':'sieve'));
    balances.push(s.coins);
    s=shops(go(s,...day10),stress?4:6,true,stress?null:'town');
    if(stress)s=sign(s);
    else s=go(s,buy('stall'),buy('waylamp'));
    balances.push(s.coins);
    assert.ok(balances.every(n=>n>=0));
    if(stress)assert.deepEqual(balances,[70,135,115,124,53,42,41]);
    if(initial===280&&!premium)assert.deepEqual(balances,[220,373,373,209,250,409,478]);
    if(initial===492){assert.equal(s.coins,690);replay(s);}
    if(premium)assert.equal(s.coins,1133);
    if(!stress)assert.deepEqual([shop(s).net,shop(s).contractsNet],[864,384]);
    assert.equal(s.sapphires-base.sapphires,100+(premium?10:0));
    assert.equal(exp(s).economy.estateGift,undefined);
    assert.ok(['log','seller','gardener','apprentice'].every(id=>shop(s).owned[id]));
  }
});
test('Harvest mastery, finite production, seller and output buffers: active and offline converge',()=>{
  let start=go(load(),open,...story,buy('log'),buy('seller'));
  no(start,buy('gardener'),A('GROW'),A('LINE'));
  start=go(practice(start),buy('gardener'),buy('apprentice'));
  const trained=go(start,A('LINE'));
  no(trained,A('LINE'),A('BATCH'),A('GROW'),A('LOG',{choice:'plant'}),{type:'PLANT'},{type:'ECON_PLANT',target:'bed',item:'herb'});
  const mid=tick(trained,90000);
  assert.equal(shop(mid).line.phase,'brew');
  assert.equal(shop(mid).stock.potion,0);
  const first=tick(mid,60000);
  assert.equal(shop(first).stock.potion,2);
  assert.equal(shop(first).sold,0);
  const reload=load(replay(first),trained.now+20*60000);
  const done=tick(trained,20*60000);
  assert.deepEqual(done,reload);
  assert.deepEqual([shop(done).sold,shop(done).stock.potion,shop(done).net,shop(done).commission],[6,0,126,18]);
  assert.equal(shop(done).line,null);
  assert.deepEqual(shop(done).bin,{potion:0,mushroom:0,herb:0});
  assert.equal(load(replay(done),done.now+3650*DAY).coins,done.coins);
  const raw=tick(go(start,A('GROW')),300000);
  assert.deepEqual(shop(raw).bin,{potion:0,mushroom:6,herb:6});
  no(raw,A('GROW'),A('LINE'));
  const stored=tick(go(raw,A('BATCH')),60000);
  assert.deepEqual(shop(stored).bin,{potion:2,mushroom:4,herb:4});
  const taken=go(stored,A('TAKE'));
  assert.equal(taken.inventory.potion,2);
  no(taken,A('TAKE'));
  replay(taken);
  const idle=go(start,duty('off'));
  no(idle,A('LINE'));
  const paused=tick(go(trained,duty('off')),3600000);
  assert.equal(shop(paused).sold,0);
  assert.equal(shop(paused).stock.potion,6);
  assert.equal(shop(paused).demand,24);
  replay(paused);
});
test('Replacing fixtures refunds only once; premium extra stock can feed a distinct wholesale order',()=>{
  let s=go(load(),open,...story,{type:'ECON_BANK',id:'1000'});
  const cash=s.coins;
  s=practice(go(s,buy('log'),buy('seller'),buy('still'),buy('apprentice')));
  assert.equal(cash-s.coins,655);
  for(const [id,n] of [['gemlog',90],['clerk',150],['gemstill',185],['alchemist',230]]){
    assert.equal(offer(s,id).credit,n);
    s=go(s,buy(id));no(s,buy(id));assert.equal(offer(s,id).credit,0);
  }
  no(s,buy('log'),buy('seller'),buy('still'),buy('apprentice'));
  assert.equal(s.coins,cash);
  s=go(s,buy('gardener'));
  s=tick(go(s,A('LINE')),20*60000);
  assert.equal(shop(s).net,126);assert.equal(shop(s).bin.potion,2);
  s=tick(s,shop(s).resetAt-s.now);
  s=tick(go(s,A('LINE')),20*60000);
  assert.equal(shop(s).net,252);assert.equal(shop(s).bin.potion,4);
  s=go(s,reserve('road'));no(s,reserve('road'),A('TAKE'),deliver('town'));
  s=go(s,deliver('road'));no(s,deliver('road'));
  assert.equal(shop(s).net+shop(s).contractsNet,340);
  replay(s);
});
test('Three weekly merit edges, no bank gift or duplicate reward, seven-day reset',()=>{
  let s=go(load(),open,...story,buy('log'));
  const rewards=['sales','orders','crops'].map(id=>A('MERIT',{id}));
  no(s,...rewards);
  const base=s.sapphires;
  s=practice(s);
  s=tick(go(s,{type:'PLANT'}),90000);
  s=go(s,{type:'HARVEST'});
  s=go(bottles(s,6),reserve('small'),deliver('small'),stock());
  for(let i=0;i<4;i++)s=tick(s,45000,true);
  s=go(s,...rewards);
  no(s,...rewards);
  assert.equal(s.sapphires,base+30);
  const next=load(replay(s),s.now+7*DAY);
  assert.deepEqual(shop(next).week,{no:1,sales:0,orders:0,crops:0,claimed:[]});
  no(next,...rewards);
  assert.equal(next.sapphires,base+30);
});
test('Two swappable artifact slots, manual mastery and paid crafting need real materials',()=>{
  let s=go(load(),open,...story,{type:'ECON_BANK',id:'1000'},buy('waylamp'),buy('sieve'),buy('gemstill'));
  no(s,buy('goldsieve'),A('DISTILL',{choice:'start'}),A('CRAFT',{id:'sprout'}));
  s=go(s,equip('waylamp'),equip('sieve'));
  assert.deepEqual(shop(s).slots,{research:'waylamp',craft:'sieve'});
  assert.equal(exp(s).lens.equipped,false);
  s=go(s,{type:'EXP_EQUIP',id:'lunar-lens',choice:'equip'});
  assert.deepEqual(shop(s).slots,{research:'lunar-lens',craft:'sieve'});
  s=go(s,equip('waylamp'),A('POLISH',{id:'waylamp'}));
  no(s,A('POLISH',{id:'waylamp'}));
  const distill=A('DISTILL',{choice:'start'}),pour=A('DISTILL',{choice:'take'});
  s=go(s,gate,wild('road','mistmint'),back,distill);
  no(s,pour,distill,buy('goldsieve'));
  s=go(tick(s,300000),pour,buy('goldsieve'),equip('goldsieve'),buy('cellar'));
  assert.equal(s.inventory.dewdrop,1);
  s=go(s,gate,wild('road','mistmint'),back,distill);
  s=go(tick(s,60000),pour);
  assert.equal(s.inventory.dewdrop,3);
  no(s,pour);
  s=go(s,A('CELLAR',{choice:'start'}));
  no(s,A('CELLAR',{choice:'take'}));
  s=go(tick(s,120000),A('CELLAR',{choice:'take'}),reserve('mature'),deliver('mature'));
  assert.equal(s.inventory.dewdrop,2);
  assert.equal(s.inventory.reservewine,0);
  assert.equal(shop(s).contractsNet,68);
  s=go(s,stand('village','forest'),wild('forest','forestroot'),stand('forest','village'),A('CRAFT',{id:'sprout'}),equip('sprout'));
  assert.equal(shop(s).slots.research,'waylamp');
  assert.equal(shop(s).slots.craft,'sprout');
  const before=homeInventory(s).herb;
  s=go(tick(go(s,{type:'PLANT'}),90000),{type:'HARVEST'});
  assert.equal(homeInventory(s).herb,before+3);
  replay(s);
});

test('Saved offer, separate contract desk slots, stock-aware clerk, and legacy herb mastery',()=>{
  let s=go(load(),{type:'ECON_PLANT',target:'bed',item:'herb'});
  s=go(tick(s,120000),{type:'ECON_HARVEST',target:'bed'},open,...day4,...day5,{type:'ECON_BANK',id:'1000'},
    buy('portfolio'),buy('clerk'),A('RULE',{choice:'on'}),A('PIN',{id:'small'}));
  assert.equal(shop(s).herb,true);
  const old=shop(s).resetAt;
  s=tick(bottles(s,6),old-s.now);
  assert.equal(shop(s).pin,'small');
  s=go(s,reserve('small'));
  assert.equal(shop(s).pin,null);
  no(s,reserve('road'));
  s=go(s,buy('desk'),reserve('road'));
  assert.equal(s.inventory.potion,0);
  assert.deepEqual(Object.keys(shop(s).contracts),['small','road']);
  no(s,stock(),reserve('small'));
  s=go(s,deliver('small'),A('CANCEL',{id:'road'}),stock());
  assert.equal(shop(s).stock.potion,4);
  const balance=s.coins;
  s=load(replay(s),s.now+4*45000);
  assert.equal(s.coins,balance+4*26);
  assert.equal(shop(s).demand,0);
  assert.equal(shop(s).commission,16);
  assert.equal(shop(s).contractsNet,40);
  replay(s);
});

