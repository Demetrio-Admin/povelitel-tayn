import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadState, reduce, saveState } from '../src/economy/state.js';
import { forestView, regionView, swampView } from '../src/economy/regionalEconomy.js';
import { SWAMP_ORDER, TRADE_TERMS, swampSlot } from '../src/economy/lateEconomy.js';
import { freeBoard, freeSource } from '../src/economy/freeEconomy.js';
import { expansionSource } from '../src/economy/expansionProgress.js';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/economy-estate-6a6898e.json', import.meta.url)));
const load=(raw=fixture,now=raw.now)=>loadState({getItem:()=>JSON.stringify(raw)},now);
const E=s=>s.free.expansion,S=s=>E(s).swampRegion,T=s=>E(s).trade,roadWorks=s=>E(s).regional;
const count=(s,item)=>s.inventory[item]||0;
const {shift,visitor}=TRADE_TERMS;
const op=(name,props={})=>({type:'REGION_'+name,target:'swamp',...props});
const road=(name,props={})=>({type:'REGION_'+name,...props});
const trade=(name,props={})=>({type:'TRADE_'+name,...props});
const buy=id=>op('BUY',{id});
const estate=id=>({type:'ECON_BUY',id});
const walk=(id,target)=>({type:'EXP_WALK',id,target});
const puzzle=target=>(id,choice='inspect')=>({type:'EXP_PUZZLE',target,id,choice});
const select=id=>({type:'EXP_FAMILIAR',id});
const toForest=walk('village','forest'),toSwamp=walk('forest','swamp');
const backForest=walk('swamp','forest'),back=walk('forest','village');
const toRoad=walk('village','road'),backRoad=walk('road','village');
const roadPuzzle=puzzle('road'),station=puzzle('station'),town=puzzle('town');
const roadPath=[toRoad,roadPuzzle('innkeeper','talk'),select('veresk'),roadPuzzle('bridge-roots','life'),
  select('owl'),roadPuzzle('wheel-track','astral'),...['bridge','pine','pine','pine','inn','inn']
    .map(k=>roadPuzzle('waystone-'+k,'turn')),roadPuzzle('driver','talk'),roadPuzzle('road-seal','astral')];
const stationPath=[walk('road','station'),station('keeper','talk'),
  ...['west','center','east'].map(k=>station('sample-'+k,'life')),
  ...['west','center','east'].map(k=>station('valve-'+k,'turn')),
  station('dispatch'),station('workshop','talk'),walk('station','road')];
const townPath=[walk('road','town'),town('fair-driver','talk'),town('vial','astral'),
  town('fair-stall','place'),town('fair-cart','place'),town('fair-lantern','place'),
  town('apothecary','talk'),town('council'),walk('town','road')];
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
function atMinute(s,minute) {
  const started=s.history.find(a=>a.type==='EXPANSION_START').now,ring=24*60000;
  const delta=(minute*60000-(s.now-started)%ring+ring)%ring;
  return delta?tick(s,delta):s;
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
const light=choice=>op('EVENT',{id:'lights',choice}),basket=choice=>op('EVENT',{id:'basket',choice});
const views=[light('look-lower'),light('look-upper')],lamps=[light('align-ring'),light('align-notch')];
const plant=op('PLANT'),harvest=op('HARVEST'),collect=op('COLLECT'),brew=op('BREW');
const deliver=op('DELIVER',{id:SWAMP_ORDER}),cancel=op('CANCEL',{id:SWAMP_ORDER});
const offer=s=>swampView(s).sections.find(q=>q.id==='contracts').rows[0];
const request=s=>offer(s).buttons.find(b=>b.action.type==='REGION_ACCEPT')?.action;
const transfer=(name,item,choice='one')=>op(name,{item,choice});
const villageWax=s=>freeBoard(s).find(q=>q.kind==='REEDWAX');
function waxAtHome(s) {
  s=gather(gather(go(s,toForest,toSwamp),'marshreed'),'mistflower');
  s=go(s,backForest,back);
  return batch(s,'REEDWAX');
}

test('Pristine pre-owl story remains intact; first new worksite opens on owl rescue even before Savva',()=>{
  let s=replay(load());
  assert.equal(S(s),undefined);
  assert.equal(swampView(s).unlocked,true);
  no(s,buy('house'));
  const index=fixture.history.findIndex(a=>a.type==='EXP_PUZZLE'&&a.id==='owl'),a=fixture.history[index];
  s=load({...fixture,now:a.now,history:fixture.history.slice(0,index)});
  assert.equal(E(s).scene,'swamp');
  assert.equal(E(s).swamp.owl,false);
  assert.equal(swampView(s).unlocked,false);
  no(s,buy('plot'),buy('stall'),light('look-upper'),basket('trace'));
  s=go(s,a);
  assert.equal(swampView(s).unlocked,true);
  assert.equal(swampView(s).atSwamp,true);
  assert.equal(T(s),undefined);
  const old=s.coins;
  s=go(s,buy('house'),buy('stall'));
  assert.equal(s.coins,old-235);
  assert.equal(swampView(s).capacity,12);
  assert.equal(T(s).opened,false);
  no(s,buy('plot'),transfer('STOCK','potion'),op('PRICE',{choice:'low'}));
  s=go(s,backForest,back,toForest,toSwamp);
  assert.equal(S(s).owned.house,true);
  assert.equal(roadWorks(s),undefined);
  replay(s);
});
test('One seed produces three reeds at 180 seconds; wax uses exactly the old materials and 80 seconds',()=>{
  let s=gather(go(load(),toForest,toSwamp,buy('house'),buy('plot')),'mistflower');
  const initial=count(s,'marshreed'),resin=count(s,'resin');
  s=go(s,transfer('DEPOSIT','marshreed'),plant);
  assert.equal(count(s,'marshreed'),initial-1);
  assert.equal(S(s).crop.at-s.now,180000);
  no(s,plant,harvest,buy('gardener'),op('ASSIGN'));
  s=go(s,backForest,back);
  no(s,harvest,brew,transfer('DEPOSIT','marshreed'));
  s=go(tick(replay(s),180000),toForest,toSwamp,harvest,transfer('DEPOSIT','mistflower'),transfer('DEPOSIT','resin'));
  assert.equal(count(s,'marshreed'),initial+2);
  assert.equal(swampView(s).used,2);
  s=go(s,brew);
  assert.equal(count(s,'marshreed'),initial);
  assert.equal(count(s,'resin'),resin-1);
  assert.equal(swampView(s).used,0);
  assert.equal(S(s).brew.at-s.now,80000);
  no(s,brew,collect);
  s=go(s,backForest,back);
  no(s,collect);
  s=go(tick(replay(s),80000),toForest,toSwamp,collect);
  assert.equal(count(s,'reedwax'),1);
  assert.equal(S(s).brew,null);
  no(s,collect);
  replay(s);
});
test('The false alignment is reversible; started dusk work and quoted safe-channel delivery never expire',()=>{
  let s=go(waxAtHome(load()),toForest,toSwamp);
  const old=s.coins,xp=s.xp;
  s=atMinute(s,5);
  assert.equal(swampView(s).lightsOpen,false);
  assert.match(swampView(s).lightsWhen,/До сумерек/);
  no(s,...views,light('astral'),...lamps,light('safe'),light('niche'));
  s=go(atMinute(s,15),views[0]);
  assert.equal(swampView(s).lightsOpen,true);
  s=atMinute(replay(s),21);
  assert.equal(swampView(s).lightsOpen,true);
  no(s,views[0],light('astral'));
  s=go(s,views[1],light('astral'));
  assert.equal(S(s).lights.revealed,true);
  no(s,light('miss-ring'),light('safe'));
  s=go(s,lamps[0]);
  assert.equal(S(s).boards,false);
  no(s,lamps[0],light('niche'));
  s=go(s,lamps[1],light('safe'));
  assert.equal(S(s).boards,true);
  assert.equal(S(s).lights.route,'safe');
  assert.equal(s.coins,old);
  assert.equal(count(s,'reedwax'),1);
  no(s,light('niche'),light('safe'),deliver);
  const req=request(s);
  s=go(s,req);
  assert.equal(T(s).contracts[SWAMP_ORDER].net,68);
  assert.equal(T(s).contracts[SWAMP_ORDER].xp,14);
  assert.deepEqual(S(s).owned,{});
  s=go(tick(replay(s),4*shift),backForest,back);
  assert.equal(villageWax(s),undefined);
  no(s,deliver,{type:'FREE_ACCEPT',orderId:'job-REEDWAX-0'});
  s=go(s,toForest,toSwamp,deliver);
  assert.deepEqual([s.coins-old,s.xp-xp,count(s,'reedwax'),S(s).lights.paid],[68,14,0,true]);
  assert.equal(swampSlot(s),'spent');
  no(s,deliver,req,cancel);
  s=tick(replay(s),shift);
  assert.equal(S(s).lights.route,null);
  assert.equal(S(s).boards,true,'a completed footbridge must not disappear');
  replay(s);
});
test('Village wax accepted before any swamp work stays fixed; both stations cannot pay that shift',()=>{
  let s=waxAtHome(load());
  const old=villageWax(s);
  assert.equal(old.proceeds,68);
  s=go(s,{type:'FREE_ACCEPT',orderId:old.id},toForest,toSwamp,buy('plot'));
  assert.equal(swampSlot(s),'accepted');
  assert.match(offer(s).text,/уже принят/);
  assert.equal(request(s),undefined);
  assert.equal(villageWax(s).proceeds,old.proceeds);
  s=go(s,{type:'FREE_SELL',orderId:old.id,target:old.target});
  assert.equal(swampSlot(s),'spent');
  assert.equal(request(s),undefined);
  s=tick(replay(s),shift);
  assert.ok(request(s));
  assert.equal(villageWax(s).proceeds,old.proceeds);
  replay(s);
});
test('Owl can reveal the two anchors instead of Astral; a real niche grants one rare reward, never both endings',()=>{
  let s=atMinute(go(load(),toForest,toSwamp),15);
  const before=count(s,'astraldust'),cash=s.coins;
  s=go(s,views[1],views[0],light('owl'),lamps[1],lamps[0]);
  no(s,light('miss-notch'));
  s=go(s,light('niche'));
  assert.equal(count(s,'astraldust'),before+1);
  assert.equal(s.coins,cash);
  assert.equal(S(s).lights.route,'niche');
  assert.equal(swampSlot(s),'spent');
  no(s,light('niche'),light('safe'),deliver);
  assert.equal(request(s),undefined);
  s=tick(replay(s),shift);
  assert.equal(S(s).boards,true);
  assert.equal(count(s,'astraldust'),before+1);
  assert.equal(S(s).lights.route,null);
});
test('The basket is daytime-only to start, uses Kapel and telekinesis, and gives return OR one seeded crop',()=>{
  let s=atMinute(go(load(),toForest,toSwamp,buy('plot')),20);
  no(s,basket('trace'),basket('sow'),basket('pull'));
  s=atMinute(s,4);
  no(s,basket('trace'));
  s=go(s,select('kapel'),basket('trace'));
  assert.equal(S(s).basket,'traced');
  s=atMinute(replay(s),22);
  no(s,basket('sow'),basket('trace'));
  s=go(s,basket('pull'));
  const returned=go(s,basket('return'));
  assert.equal(returned.coins,s.coins);
  assert.equal(returned.xp,s.xp);
  assert.equal(S(returned).crop,null);
  assert.equal(swampSlot(returned),'');
  no(returned,basket('return'),basket('sow'));
  const n=count(s,'marshreed'),cash=s.coins;
  s=go(s,basket('sow'));
  assert.equal(S(s).crop.at-s.now,180000);
  assert.equal(count(s,'marshreed'),n);
  assert.equal(swampSlot(s),'spent');
  no(s,basket('sow'),basket('return'),plant,harvest);
  s=go(tick(replay(s),180000),harvest);
  assert.equal(count(s,'marshreed'),n+3);
  assert.equal(s.coins,cash);
});
test('Coin and sapphire worksite upgrades do not stack, change only future timers and use real local materials',()=>{
  let s=go(load(),{type:'ECON_BANK',id:'1000'},estate('workshop'),
    ...roadPath,...stationPath,...townPath);
  s=gather(s,'mistmint');
  s=go(s,backRoad,{type:'ECON_PLANT',target:'bed',item:'lunarflower'});
  s=go(s,{type:'ECON_HARVEST',target:'bed',now:s.crop.readyAt});
  s=batch(s,'MINTOIL');
  s=gather(gather(go(s,toForest),'forestroot'),'treesap');
  s=batch(go(s,back,{type:'ECON_PROCESS',id:'rootpowder'}),'ROOTLACQUER');
  s=gather(gather(go(s,{type:'CAST',spell:'fire',target:'resin1'},toForest,toSwamp),'mistflower'),'marshreed');
  s=go(s,buy('house'),buy('plot'),buy('stall'),plant,transfer('DEPOSIT','mintoil'),transfer('DEPOSIT','rootlacquer'));
  const pre=s.coins;
  const gems=go(s,buy('gemglass'),buy('gemhearth'));
  assert.equal(gems.sapphires,s.sapphires-340);
  assert.equal(swampView(gems).offers.find(q=>q.id==='glass').replacedBy,'gemglass');
  no(gems,buy('glass'),buy('hearth'));
  s=go(s,buy('glass'),buy('hearth'),buy('rack'));
  assert.equal(swampView(s).capacity,16);
  assert.equal(pre-s.coins,340);
  assert.equal(swampView(s).used,0);
  assert.equal(S(s).crop.at-s.now,180000);
  no(s,buy('gemglass'),buy('gemhearth'));
  s=go(tick(replay(s),180000),harvest,plant,brew);
  assert.equal(S(s).crop.at-s.now,153000);
  assert.equal(S(s).brew.at-s.now,68000);
  replay(s);
});
test('Ustinya requires a manual harvest and takes just one real seed at a time',()=>{
  let s=go(load(),toForest,toSwamp,buy('plot'),plant);
  no(s,buy('gardener'),op('ASSIGN'));
  s=go(tick(s,180000),harvest,buy('gardener'));
  no(s,op('ASSIGN'));
  const n=count(s,'marshreed');
  s=go(s,plant,op('ASSIGN'));
  assert.equal(S(s).plantQueue,true);
  assert.equal(count(s,'marshreed'),n-2);
  no(s,op('ASSIGN'));
  s=tick(replay(s),300000);
  assert.equal(S(s).plantQueue,true,'the assistant does not collect or sow without your harvest');
  s=go(s,harvest);
  assert.equal(S(s).plantQueue,false);
  assert.deepEqual(S(s).crop,{at:s.now+180000,n:3,assisted:true});
  s=go(tick(s,shift*3),harvest);
  assert.equal(S(s).crop,null);
  assert.equal(count(s,'marshreed'),n+4);
  replay(s);
});
test('Wax retail credits normal +50 by hand or +44 staffed, and consumes eight of the same network demand units',()=>{
  let s=go(waxAtHome(load()),tradeOpen,toForest,toSwamp,buy('stall'),transfer('STOCK','reedwax'));
  const pre=s.coins;
  no(s,buy('seller'),op('SERVE',{step:'0'}));
  s=tick(s,visitor,false);
  assert.equal(S(s).sold,0);
  s=tick(s,visitor,true);
  assert.deepEqual([S(s).sold,s.coins-pre,T(s).demand],[1,50,16]);
  s=go(s,buy('seller'));
  const q=swampView(s).sections.find(g=>g.id==='stall').rows.find(q=>q.id==='reedwax');
  assert.match(q.text,/\+44 чистыми\. Спрос: 8/);
  const old=s.coins;
  s=tick(replay(s),shift*2);
  assert.equal(s.coins,old);
  assert.equal(S(s).sold,1);
});
test('Four staffed outlets draw on exactly one demand pool through very long idleness',()=>{
  const forest=(name,id)=>({type:'REGION_'+name,target:'forest',...(id?{id}:{item:'potion',choice:'one'})});
  let s=go(bottles(go(load(),tradeOpen),16),...roadPath,...stationPath,...townPath,
    road('BUY',{id:'stall'}),road('STOCK',{item:'potion',choice:'one'}));
  s=tick(s,visitor,true);
  s=go(s,road('BUY',{id:'seller'}),road('STOCK',{item:'potion',choice:'all'}),
    backRoad,toForest,forest('BUY','stall'),forest('STOCK'));
  s=tick(s,visitor,true);
  s=go(s,forest('BUY','seller'),{...forest('STOCK'),choice:'all'},toSwamp,buy('stall'),transfer('STOCK','potion'));
  s=tick(s,visitor,true);
  s=go(s,buy('seller'),transfer('STOCK','potion','all'),backForest,back,trade('BUY',{id:'seller'}),
    trade('STOCK',{item:'potion',choice:'one'}));
  const sold=q=>T(q).sold+roadWorks(q).sold+E(q).forestRegion.sold+S(q).sold;
  const profit=q=>T(q).net+roadWorks(q).net+E(q).forestRegion.net+S(q).net;
  assert.equal(T(s).demand,0);
  assert.equal(sold(s),6);
  assert.equal(profit(s),3*24+3*21);
  const views=[regionView(s),forestView(s),swampView(s)];
  assert.deepEqual(views.map(v=>v.demand),[0,0,0]);
  const cash=s.coins;
  s=tick(replay(s),shift*10000);
  assert.equal(sold(s),16);
  assert.equal(profit(s),3*24+13*21);
  assert.equal(s.coins-cash,10*21);
  replay(s);
});
test('The existing Fedot cannot carry two parcels concurrently, and swamp stock enters the separate home chest once',()=>{
  let s=go(bottles(go(load(),tradeOpen),8),...roadPath,...stationPath,road('BUY',{id:'house'}));
  if(Math.floor((s.now-T(s).openedAt)/shift)%2===1)s=tick(s,T(s).resetAt-s.now);
  const request=regionView(s).sections.find(h=>h.id==='contracts').rows.find(q=>q.id==='road').buttons[0].action;
  s=go(s,request,road('DELIVER',{id:'road'}),road('BUY',{id:'courier'}),
    road('DEPOSIT',{item:'potion',choice:'one'}),road('SHIP',{item:'potion',choice:'one'}),
    backRoad,toForest,toSwamp,buy('house'),transfer('DEPOSIT','potion'));
  const old=E(s).storage.chest.potion||0;
  no(s,transfer('SHIP','potion'));
  s=tick(replay(s),120000);
  assert.equal(E(s).storage.chest.potion,old+1);
  s=go(s,transfer('SHIP','potion'),backForest,back,toRoad,road('DEPOSIT',{item:'potion',choice:'one'}));
  assert.equal(S(s).cargo.n,1);
  no(s,road('SHIP',{item:'potion',choice:'one'}));
  s=tick(replay(s),120000);
  assert.equal(S(s).shipments,1);
  assert.equal(E(s).storage.chest.potion,old+2);
  assert.equal(roadWorks(s).stock.potion,1);
  no(s,transfer('SHIP','potion'));
  replay(s);
});
