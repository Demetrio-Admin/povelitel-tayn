// Exercise effects using actual local purchase receipts, including old-ledger
// replay and the same controls used by the village and regional trade sheets.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadState, saveState, reduce, brewStatus } from '../src/economy/state.js';
import { freeBoard } from '../src/economy/freeEconomy.js';
import { expandedGardenStatus } from '../src/economy/expansionEconomy.js';
import { tradeView, TRADE_TERMS } from '../src/economy/lateEconomy.js';
import { swampView } from '../src/economy/regionalEconomy.js';
import { homeVisual, estateAssets } from '../src/economy/worldArt.js';
import { navigation, entities, start, approach } from '../src/economy/worldData.js';
import { walkPath } from '../src/economy/world.js';
import { shelfUsed, canReheat, plotHost } from '../src/economy/packEffects.js';

const load=raw=>loadState({getItem:()=>JSON.stringify(raw)},raw.now);
const fixture=(id='estate-6a6898e')=>load(JSON.parse(readFileSync(new URL('./fixtures/economy-'+id+'.json',import.meta.url))));
const e=s=>s.free.expansion, t=s=>e(s).trade, dock=s=>e(s).swampRegion;
const pack=id=>({type:'ECON_RUBLE',id});
const build=id=>({type:'ECON_BUY',id});
const walk=(id,target)=>({type:'EXP_WALK',id,target});
const wait=(s,ms)=>go(s,{type:'TICK',now:s.now+ms});
function go(s,...events){
  for(const a of events){
    const snapshot=structuredClone(s);
    const r=reduce(s,{rules:'walk1',...a});
    assert.ok(r.ok,JSON.stringify(a)+' · '+r.message);
    assert.deepEqual(s,snapshot,'never mutate a past receipt');
    s=r.state;
  }
  return s;
}
function no(s,...events){
  for(const a of events){
    const r=reduce(s,{rules:'walk1',...a});
    assert.equal(r.ok,false,JSON.stringify(a)); assert.equal(r.state,s);
  }
}
function replay(s){
  let raw;
  assert.ok(saveState(s,{setItem:(_,json)=>{raw=JSON.parse(json);}}));
  const copy=load(raw);
  assert.deepEqual(copy,s,'replay must reproduce the entire ledger and clock');
  return copy;
}

test('Two actual bottles can be reserved and taken, the five empty vials only offset successful orders',()=>{
  const put={type:'PACK_SHELVE',item:'potion'},take={type:'PACK_TAKE',item:'potion'};
  let s=fixture();
  const order=freeBoard(s).find(q=>q.id==='job-P-3');
  no(s,put,take);
  s=go(s,pack('firstBrew'),{type:'FREE_BREW',kind:'P'});
  s=go(s,{type:'COLLECT',now:s.brewing.readyAt,orderId:s.brewing.orderId});
  assert.equal(s.inventory.potion,2);
  no(s,{...put,item:'herb'});
  s=replay(go(s,put,put));
  assert.equal(shelfUsed(s),2);assert.equal(s.inventory.potion,0);
  no(s,put,{...take,item:'tonic'});
  const request={orderId:order.id,target:order.target};
  const sale={...request,type:'FREE_SELL'};
  s=go(s,{...request,type:'FREE_ACCEPT'});
  no(s,sale);
  assert.equal(s.packFixtures.vials,5);
  s=go(s,take,take);
  const updated=freeBoard(s).find(q=>q.id===order.id);
  assert.equal(updated.pay-order.pay,4);
  const paid=replay(go(s,sale));
  assert.equal(paid.coins-s.coins,updated.proceeds);
  assert.equal(paid.packFixtures.vials,3);assert.equal(shelfUsed(paid),0);
  no(paid,sale,take,pack('firstBrew'));
});

test('Warm stove restores a single missed attempt, not a second heat discount or a second batch',()=>{
  const startBatch={type:'FREE_BREW',kind:'P'};
  const tend=s=>({type:'BREW_TEND',orderId:s.brewing.orderId,startedAt:s.brewing.startedAt});
  const retry=s=>({type:'PACK_REHEAT',orderId:s.brewing.orderId});
  let s=go(fixture(),build('floor'),pack('warmHome'),startBatch);
  no(s,retry(s));
  const cold=go(s,tend(s));
  assert.equal(canReheat(cold),true);
  no(cold,{...retry(s),orderId:'obsolete'});
  s=replay(go(cold,retry(s)));
  assert.equal(s.brewing.readyAt,cold.brewing.readyAt);
  assert.equal(brewStatus(s).canTend,true);
  no(s,retry(s));
  const missed=replay(go(s,tend(s)));
  no(missed,retry(missed),tend(missed));
  const b=brewStatus(s),now=s.now+Math.round(b.cycleMs*(b.zoneStart+b.zoneEnd)/2);
  const success=replay(go(s,{...tend(s),now}));
  assert.ok(success.brewing.tendHit && success.brewing.readyAt<cold.brewing.readyAt);
  no(success,retry(success),tend(success));
});

test('Garden and glazed extension: four independent extra plantings, four seed bonuses, no locking the regular bed',()=>{
  const plant=(target,item='herb')=>({type:'ECON_PLANT',target,item});
  const harvest=target=>({type:'ECON_HARVEST',target});
  const plot=(s,key)=>expandedGardenStatus(s).plots.find(p=>p.id===key);
  let s=go(fixture(),pack('runeBed'),pack('greenCorner'),build('bed2'),build('land'),build('greenhouse'));
  no(s,plant('glassTray'),plant('seedA','lunarflower'),plant('runeBed','forestroot'));
  s=go(wait(s,60000),pack('masterGreenhouse'));
  assert.equal(expandedGardenStatus(s).plots.length,8);
  assert.deepEqual(['seedA','seedB','glassTray','runeBed'].map(plotHost),['bed','bed','greenhouse','runeBed']);
  const ms=plot(s,'runeBed').plants[0].ms,first=plot(s,'seedA').plants[0].ms;
  assert.equal(first,ms*.8);
  s=replay(go(s,plant('seedA'),plant('seedB'),plant('runeBed'),plant('glassTray')));
  assert.equal(s.packFixtures.seeds,2);
  assert.ok(!s.crop && !plot(s,'greenhouse').crop);
  no(s,plant('seedA'),harvest('seedB'));
  s=go(wait(s,first),harvest('seedA'),harvest('seedB'),plant('seedA'),plant('seedB'));
  assert.equal(s.packFixtures.seeds,0);assert.ok(plot(s,'runeBed').crop);
  s=replay(go(wait(s,ms),harvest('runeBed'),harvest('glassTray'),harvest('seedA'),harvest('seedB')));
  assert.equal(plot(s,'seedB').plants[0].ms,ms);
  // Probe navigation with the still as well as all three base beds.
  s=go(s,{type:'TRADE_OPEN'});t(s).owned.still=true;
  const nav=navigation(s.bed,s);
  for(const id of ['bed','bed2','bed3','runeBed','greenhouse','trade-still','dust2']){
    const p=entities(s).find(v=>v.id===id);
    assert.ok(p,'missing '+id);
    const route=walkPath(nav,start,approach(p));
    assert.ok(route.complete,'unreachable '+id);
  }
});

test('Village display stocks two extra units, saves six tare fees, leaves demand unchanged',()=>{
  const list=item=>({type:'TRADE_STOCK',item,choice:item==='tonic'?'one':'all'});
  let s=go(fixture(),{type:'TRADE_OPEN'});
  no(s,list('tonic'));
  const before=tradeView(s).demand;
  s=go(s,pack('marketStall'));
  assert.equal(tradeView(s).demand,before);
  // Isolate sales with ample goods; changing the shelf must not mint stock.
  s.inventory.tonic=1;s.inventory.potion=12;
  s=go(s,list('tonic'),list('potion'));
  assert.deepEqual(t(s).stock,{tonic:1,potion:9});assert.equal(s.inventory.potion,3);
  assert.equal(t(s).vials,6); no(s,list('potion'));
  const sell=s=>go(s,{type:'TICK',now:t(s).nextAt,active:true});
  for(let i=0;i<6;i++)s=sell(s);
  assert.equal(t(s).vials,0);assert.equal(t(s).demand,0);
  const free=t(s).last.net;
  s=wait(s,t(s).resetAt-s.now);
  s=sell(s);assert.equal(t(s).last.net,free-TRADE_TERMS.tare);
});

function onPier(){
  const s=go(fixture('forest-bb89b61'),walk('forest','village'),{type:'TRADE_BUY',id:'seller'},
    walk('village','road'),{type:'REGION_SHIP',item:'dust',choice:'one'});
  return go(wait(s,120000),pack('guild'),walk('road','village'),{type:'TRADE_SIGN',choice:'leaf'},
    walk('village','forest'),walk('forest','swamp'),{type:'REGION_BUY',target:'swamp',id:'house'},pack('dockWarehouse'));
}
test('Pier dispatch and order reserves neither duplicate cargo nor take shared stock twice; signs persist',()=>{
  const crate=(id,item,op='RESERVE')=>({type:'REGION_'+op,target:'swamp',id,item});
  const freight=crate('freight','herb'), local=crate('local','reedwax');
  const use=crate('freight','herb','DISPATCH');
  let s=replay(onPier());
  assert.equal(t(s).sign,'leaf'); no(s,{type:'TRADE_SIGN',choice:'not-a-mark'},use);
  dock(s).stock={reedwax:4,herb:6};
  no(s,crate('local','herb'));
  s=go(s,local,local,local,local,freight,freight,freight,freight);
  no(s,freight,local);
  assert.deepEqual(dock(s).stock,{herb:2});
  const ctr=s=>swampView(s).sections.find(p=>p.id==='contracts').rows[0];
  s=go(s,ctr(s).buttons[0].action);
  s=go(s,ctr(s).buttons[0].action);
  assert.equal(dock(s).crates.local.reedwax,3);
  s=go(s,crate('local','reedwax','RELEASE'),use);
  assert.equal(dock(s).stock.reedwax,1);
  assert.deepEqual(dock(s).cargo,{item:'herb',n:4,at:s.now+120000});
  s=go(s,freight); no(s,use);
  const start=e(s).storage.chest.herb||0;
  s=wait(s,119999);assert.ok(dock(s).cargo);
  s=wait(s,1);assert.equal(e(s).storage.chest.herb,start+4);assert.ok(!dock(s).cargo);
  assert.equal(dock(s).crates.freight.herb,1);
});

test('Luxury fittings change actual house assets, not income or craft bonuses',()=>{
  const s=wait(go(fixture(),build('floor'),build('window'),build('roof')),30000);
  const next=replay(go(s,pack('luxuryHome')));
  const art=estateAssets(homeVisual(next)).map(pair=>pair[0]);
  assert.ok(art.includes('pack-cabinet')&&art.includes('gemwindow')&&art.includes('pack-lamp'));
  assert.deepEqual(e(next).economy,e(s).economy);
  assert.deepEqual(freeBoard(next),freeBoard(s));
});
