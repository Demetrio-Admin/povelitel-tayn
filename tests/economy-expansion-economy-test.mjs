import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,loadState,saveState,reduce,brewStatus,growthStatus} from '../src/economy/state.js';
import {freeBoard,freeRecipes,freeSource,freeGoal,freeUpgrades} from '../src/economy/freeEconomy.js';
import {expansionStatus} from '../src/economy/expansionProgress.js';
import {
  expandedGardenStatus, expansionBudget, expansionShop, hasExpansionUpgrade, expansionPetStatus, artifactStatus,
  expandedHeatWindow, expandedMovementBonus, lifeTrial, millStatus, expandedTradeBuy, expansionPremium,
  houseStage, estateTrialGrant, greenhousePoint, estateGemOffers, hearthCharm,
} from '../src/economy/expansionEconomy.js';
import {storageStatus,homeInventory} from '../src/economy/expansionInventory.js';

const NOW=Date.UTC(2026,11,15,8);
const A=(type,props={})=>({type,...props});
const g=id=>A('GATHER',{id});
const cast=(target,spell)=>A('CAST',{target,spell});
const sell=(s,orderId,choice)=>A('FREE_SELL',{orderId,target:freeBoard(s).find(q=>q.id===orderId)?.target,choice});
const accept=orderId=>A('FREE_ACCEPT',{orderId});
const cook=kind=>A('FREE_BREW',{kind});
const collect=s=>A('COLLECT',{orderId:s.brewing.orderId,now:s.brewing.readyAt});
const buy=id=>A('ECON_BUY',{id});
const baseBuy=id=>A('FREE_BUY',{id});
const shift=(type,item,choice='all')=>A('STORE_'+type,{item,choice});
const enter=(target,choice)=>A('EXP_ENTER',{target,choice});
const exit=target=>A('EXP_EXIT',{target});
const puzzle=(target,id,choice)=>A('EXP_PUZZLE',{target,id,choice});
const harvest=(target,id)=>A('EXP_GATHER',{target,id});
const pet=id=>A('EXP_FAMILIAR',{id});
const demo=id=>A('PET_DEMO',{id,choice:'activate'});
const store=s=>s.free.expansion;
const wallet=s=>[s.coins,s.sapphires,s.xp,s.orders];
function go(s,...events) {
  for (const e of events) {
    const before=JSON.stringify(s), r=reduce(s,e);
    assert.ok(r.ok,JSON.stringify(e)+' · '+r.message);
    assert.equal(JSON.stringify(s),before);
    s=r.state;
  }
  return s;
}
function no(s,...events) {
  for (const e of events) {
    const r=reduce(s,e);
    assert.equal(r.ok,false,JSON.stringify(e)+' succeeded unexpectedly');
    assert.deepEqual(r.state,s);
    assert.ok(r.message);
  }
  return s;
}
function replay(s) {
  const data=new Map(), stub={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  assert.ok(saveState(s,stub));
  const recovered=loadState(stub,s.now);
  assert.deepEqual(recovered,s);
  return recovered;
}
function gather(s,id) {
  const n=freeSource(s,id);
  assert.ok(n&&!n.locked,id);
  const event=A(n.spell?'CAST':'GATHER',{id,target:id,spell:n.spell||undefined,now:Math.max(s.now,n.readyAt)});
  return go(s,event);
}
function pa(s,kind='P') {
  const b=go(s,cook(kind));
  return go(b,collect(b));
}
function tutorial() {
  let s=go(initialState(NOW),A('SELECT',{hero:'witch'}),A('INTRO'),
    ...['cobweb','rubbish','broom'].map(id=>A('CLEAN',{id})),g('wood1'),g('stone1'),g('stone2'),
    A('REPAIR',{target:'hearth'}),cast('hearth','fire'),g('wood2'),A('REPAIR',{target:'cauldron'}),A('GORAN'),
    g('herb1'),cast('log','telekinesis'),g('mushroom1'),A('ADD',{item:'herb'}),A('ADD',{item:'mushroom'}),A('BREW'));
  s=go(s,collect({ ...s, brewing:{ ...s.brewing,orderId:'help' } }),A('HEAL'),A('FREE_START',{id:'trial7'}));
  return s;
}
function first(s) {
  if (s.inventory.herb<2) s=gather(gather(s,'herb1'),'herb2');
  s=gather(gather(s,'mushroom1'),'mushroom2');
  s=pa(go(s,accept('job-story-agafya')));
  return go(s,sell(s,'job-story-agafya'));
}
function sites(s) {
  const seq=[
    ['garden',[['mirror-west','1'],['mirror-east','3']]],
    ['mill',[['stone-west','bank'],['stone-east','bank'],['gate-west','open'],['gate-center','closed'],['gate-east','open']]],
    ['chamber',[['mural','inspect'],['record','inspect'],['ember-roots','fire'],['ember-moon','fire'],['ember-tide','fire']]],
  ];
  for (const [scene,rows] of seq) s=go(s,enter(scene),...rows.map(([id,c])=>puzzle(scene,id,c)),exit(scene));
  return s;
}
function magic2(s,id='fire') {
  const seq=id==='fire'?['ring','dim','stop']:['grip','lift','left'];
  return go(s,...seq.map(choice=>A('FREE_TRIAL',{spell:id,choice})),baseBuy(id));
}
function fox(s) {
  return go(s,A('SPRING_START'),...['crescent','star','spiral'].map(id=>A('SPRING_MOVE',{id,choice:id})),
    ...[25,40,55].map((n,i)=>A('SPRING_HEAT',{id:['left','center','right'][i],choice:String(n)})),
    A('SPRING_AWAKEN'),A('FOX_SENSE'),A('FOX_CACHE'));
}
function early() { return sites(fox(first(go(tutorial(),A('EXPANSION_START'))))); }
function deep(s,route='fire') {
  if (!(s.magic.fire>=2||s.magic.telekinesis>=2)) s=magic2(s,route==='fire'?'fire':'tk');
  return go(s,enter('forest',route),puzzle('forest','root-trace','inspect'),puzzle('forest','fawn','life'),pet('veresk'),
    puzzle('forest','tree-stones','telekinesis'),puzzle('forest','tree-bramble','fire'),
    puzzle('forest','tree-roots','veresk'),puzzle('forest','tree-heart','life'),puzzle('forest','swamp-trace','inspect'));
}
function bog(s) {
  return go(s,enter('swamp'),puzzle('swamp','herbalist','talk'),
    pet('kapel'),puzzle('swamp','swamp-water','kapel'),pet('veresk'),puzzle('swamp','swamp-roots','veresk'),
    ...['reflect-leaf','reflect-eye','reflect-moon'].map(id=>puzzle('swamp',id,'inspect')),puzzle('swamp','owl','rescue'));
}

test('Nominal optional investment rows match 620/730/1140 with the greenhouse; legacy spoon and dryer are not repurchased',()=>{
  let s=go(tutorial(),A('EXPANSION_START'));
  for (const day of [1,2,3]) {
    const budget=expansionBudget[day];
    const original=expansionShop(s).offers.filter(o=>o.day===day&&!['seedrack','runeburner'].includes(o.id));
    assert.equal(original.reduce((sum,o)=>sum+o.price,0)+
      Object.values(budget.existing).reduce((a,b)=>a+b,0),budget.spending);
  }
  // Existing purchases are legacy records, not another SKU after migration.
  s={ ...s,dryer:true,free:{ ...s.free,upgrades:{ ...s.free.upgrades,dryer:true },premium:{...s.free.premium,spoon:true} } };
  assert.ok(expansionShop(s).offers.find(o=>o.id==='dryer').owned);
  no(s,buy('dryer'));
  const all=expansionPremium(s);
  for (const [id,price] of [['salamander',500],['griffin',1500],['dragon',3000]]) {
    const row=all.find(p=>p.id===id);
    assert.equal(row.price,price);
    assert.equal(row.currency,'ruble');
    assert.ok(!row.available);
    no(s,demo(id));
  }
});

test('Old >50-item bag, tracked order and unsold brew remain untouched across marker and replay',()=>{
  let s=tutorial();
  for(let i=0;i<55;i++) s=gather(s,'herb1');
  s=gather(gather(s,'mushroom1'),'mushroom2');
  s=go(s,accept('job-story-agafya'),cook('P'));
  const prev=s;
  s=go(s,A('EXPANSION_START'));
  assert.ok(storageStatus(s).bagUsed>50);
  assert.equal(storageStatus(s).bagLimit,50);
  assert.deepEqual(s.inventory,prev.inventory);
  assert.deepEqual(s.brewing,prev.brewing);
  assert.deepEqual(s.free.accepted,prev.free.accepted);
  assert.deepEqual(s.history.slice(0,-1),prev.history);
  assert.deepEqual(wallet(s),wallet(prev));
  no(s,g('herb4'),shift('DEPOSIT','herb'),A('EXPANSION_START'));
  s=go(s,collect(s));
  assert.equal(storageStatus(s).overflow.potion,2);
  no(s,shift('CLAIM','potion'));
  for(let i=1;i<=6;i++) s=go(s,A('FREE_RAW',{item:'herb',now:s.now+i}));
  s=go(s,shift('CLAIM','potion'));
  assert.equal(s.inventory.potion,2);
  s=go(s,sell(s,'job-story-agafya'));
  assert.equal(s.coins,90);
  replay(s);
});

test('Chest is unlocked before forest, transfers and recipes use exact amounts without destroying stock',()=>{
  let s=early();
  assert.ok(storageStatus(s).available);
  assert.equal(storageStatus(s).chestLimit,100);
  s=go(s,A('STORE_EXPAND',{id:'chest',step:'1'}));
  assert.equal(storageStatus(s).chestLimit,125);
  no(s,A('STORE_EXPAND',{id:'chest',step:'1'}),shift('DEPOSIT','__proto__'));
  s=gather(gather(gather(gather(s,'herb1'),'herb2'),'mushroom1'),'mushroom2');
  const found=gather(s,'herb3');
  s=go(found,shift('DEPOSIT','herb'),shift('DEPOSIT','mushroom'));
  assert.equal(s.inventory.herb,0);
  assert.equal(homeInventory(s).herb,3);
  assert.equal(storageStatus(s).chestUsed,5); // Only the supplies deposited explicitly.
  s=pa(s);
  assert.equal(s.inventory.potion,2);
  assert.equal(storageStatus(s).chest.herb,1);
  assert.ok(!storageStatus(s).chest.mushroom);
  const end=go(s,shift('WITHDRAW','herb'));
  assert.equal(end.inventory.herb,1);
  assert.equal(storageStatus(end).chestUsed,0);
  const at=go(end,enter('garden'));
  no(at,shift('WITHDRAW','herb'),shift('DEPOSIT','herb'),cook('P'));
  replay(at);
});

test('Free forest and swamp route, recipes R/O/M/L, milling and Life II have real consequences',()=>{
  let s=deep(early());
  assert.equal(expansionStatus(s).day,3);
  assert.equal(s.magic.life,1);
  assert.equal(expansionPetStatus(s,'veresk').xp,15);
  s=go(s,harvest('forest','forestroot'),harvest('forest','pollen'),harvest('forest','treesap'));
  const forLife=go(s,exit('forest'),buy('workshop'));
  assert.ok(millStatus(forLife).available);
  const processed=go(forLife,A('ECON_PROCESS',{id:'rootpowder'}));
  assert.equal(processed.inventory.forestroot,0);
  assert.equal(processed.inventory.rootpowder,1);
  assert.equal(freeRecipes(processed).find(r=>r.kind==='O').needs.rootpowder,1);
  let replacement=go(processed,enter('forest'),A('EXP_GATHER',{
    target:'forest',id:'forestroot',now:store(processed).nodes.forestroot,
  }),exit('forest'));
  replacement=gather(replacement,'resin1'); replacement=pa(replacement,'O');
  assert.equal(replacement.inventory.soothingbalm,1);
  assert.equal(replacement.inventory.rootpowder,0);
  replay(replacement);
  let brewing=go(s,exit('forest')); brewing=gather(brewing,'herb1');
  brewing=go(brewing,accept('job-R-0'));
  assert.equal(freeRecipes(brewing).find(r=>r.kind==='R').pay,70);
  const brewed=pa(brewing,'R');
  s=go(brewed,sell(brewed,'job-R-0'));
  assert.equal(s.coins-brewing.coins,70);
  assert.equal(s.inventory.restorative,0);
  assert.ok(freeBoard(s).some(q=>q.id==='job-R-1'&&q.target==='miller'));
  s=bog(s);
  assert.equal(s.magic.astral,1);
  assert.ok(expansionStatus(s).complete);
  assert.ok(freeRecipes(s).find(r=>r.kind==='M').unlocked);
  assert.ok(freeRecipes(s).find(r=>r.kind==='L').unlocked);
  s=go(s,harvest('swamp','marshreed'),harvest('swamp','mistflower'),harvest('swamp','astraldust'),exit('swamp'));
  s=gather(s,'herb1'); s=pa(s,'M');
  assert.equal(s.inventory.marshdraught,1);
  let starlight=go(s,enter('swamp'),A('EXP_GATHER',{
    target:'swamp',id:'mistflower',now:store(s).nodes.mistflower,
  }),exit('swamp'),enter('forest'));
  starlight=go(starlight,A('EXP_GATHER',{
    target:'forest',id:'pollen',now:Math.max(starlight.now,store(starlight).nodes.pollen),
  }),exit('forest'));
  assert.ok(freeRecipes(starlight).find(r=>r.kind==='L').available);
  starlight=pa(starlight,'L');
  assert.equal(starlight.inventory.starlight,1);
  replay(starlight);
  s=go(s,enter('forest'),harvest('forest','forestroot'),harvest('forest','pollen'));
  s=go(s,exit('forest'));
  assert.ok(lifeTrial(s).available);
  no(s,buy('life'),A('ECON_LIFE_TRIAL',{choice:'miss-root'}));
  for (const [i,choice] of ['root','living','release'].entries())
    s=go(s,A('ECON_LIFE_TRIAL',{choice,step:String(i)}));
  s=go(s,buy('life'),enter('forest'));
  assert.equal(s.magic.life,2);
  if ((store(s).nodes.treesap||0)<=s.now) s=go(s,harvest('forest','treesap'));
  const c=s;
  s=go(s,A('ECON_LIFE_RESTORE',{target:'treesap'}),harvest('forest','treesap'));
  assert.equal(s.inventory.treesap,(c.inventory.treesap||0)+1);
  no(s,A('ECON_LIFE_RESTORE',{target:'treesap'}));
  replay(s);
});

test('Marfa does not silently withhold money; insist, accept discount and walk away are distinct',()=>{
  let s=early();
  s=gather(gather(gather(gather(s,'herb1'),'herb2'),'mushroom1'),'mushroom2');
  s=pa(go(s,accept('job-P-0'))); s=go(s,sell(s,'job-P-0'));
  s=gather(gather(gather(gather(s,'herb1'),'herb2'),'mushroom1'),'mushroom2');
  s=pa(go(s,accept('job-marfa')));
  assert.ok(freeBoard(s).find(j=>j.id==='job-marfa').haggle);
  no(s,sell(s,'job-marfa'),sell(s,'job-marfa','other'));
  for (const [choice,profit,count] of [['insist',40,0],['discount',30,0],['decline',0,2]]) {
    const got=go(s,sell(s,'job-marfa',choice));
    assert.equal(got.coins,s.coins+profit);
    assert.equal(got.inventory.potion,count);
    assert.ok(!freeBoard(got).some(j=>j.id==='job-marfa'));
    replay(got);
  }
});

test('Small repairs, independent beds, reusable lunar seed, and timers change play',()=>{
  let s=early();
  s=go(s,buy('floor'),A('PLACE',{position:{x:1185,y:4714},valid:true}));
  assert.equal(freeRecipes(s).find(r=>r.kind==='P').ms,57000);
  s=go(s,A('ECON_PLANT',{target:'bed',item:'lunarflower'}));
  assert.equal(s.inventory.seedLunarflower,0);
  no(s,A('HARVEST',{now:s.crop.readyAt}));
  s=go(s,A('ECON_HARVEST',{target:'bed',now:s.crop.readyAt}));
  assert.deepEqual([s.inventory.lunarflower,s.inventory.seedLunarflower],[2,1]);
  // Use real story income to cover the repairs, then commit a timed roof edge.
  s=go(deep(s),exit('forest'));
  for (const id of ['job-P-0','job-P-1']) {
    for (const raw of ['herb1','herb2','mushroom1','mushroom2']) s=gather(s,raw);
    s=pa(go(s,accept(id))); s=go(s,sell(s,id));
  }
  s=go(s,buy('window'),buy('roof'),buy('bed2'));
  assert.equal(expandedHeatWindow(s),.04);
  const [bed1,bed2]=expandedGardenStatus(s).plots;
  assert.notEqual(bed1.x,bed2.x);
  const roof=expansionShop(s).offers.find(o=>o.id==='roof');
  assert.equal(roof.finishAt-s.now,30000);
  assert.ok(!hasExpansionUpgrade(s,'roof'));
  s=go(s,A('TICK',{now:roof.finishAt}));
  assert.ok(hasExpansionUpgrade(s,'roof'));
  s=go(s,A('ECON_PLANT',{target:'bed2',item:'herb'}));
  const young=expandedGardenStatus(s).plots[1].crop;
  assert.equal(young.readyAt-young.plantedAt,81000);
  replay(s);
});

test('Premium demos have gated explicit local license, actual bonuses, and a single active slot',()=>{
  let s=deep(early());
  assert.equal(expansionPetStatus(s,'griffin').canTest,true);
  no(s,pet('salamander'));
  s=go(s,demo('salamander'),demo('griffin'),demo('dragon'));
  assert.equal(s.sapphires,5);
  assert.equal(expansionStatus(s).familiar.active,'veresk');
  no(s,demo('salamander'));
  s=go(s,harvest('forest','pollen'),exit('forest'),pet('dragon'),buy('lens'));
  const u=expansionShop(s).offers.find(o=>o.id==='lens');
  assert.equal(u.finishAt-s.now,48000);
  s=gather(gather(gather(gather(s,'herb1'),'herb2'),'mushroom1'),'mushroom2');
  s=go(s,pet('salamander'),cook('P'));
  assert.equal(expandedHeatWindow(s),.02);
  const old=s.brewing;
  s=go(s,A('PET_ABILITY',{target:'salamander',id:'heat',orderId:old.orderId}));
  assert.equal(s.brewing.readyAt,old.readyAt-9000);
  no(s,A('PET_ABILITY',{target:'salamander',id:'heat',orderId:old.orderId}));
  s=go(s,pet('griffin'));
  assert.equal(expandedHeatWindow(s),0);
  assert.equal(expandedMovementBonus(s),1.08);
  assert.ok(expansionPetStatus(s,'griffin').sightings.some(r=>r.item==='treesap'));
  s=go(s,enter('forest'));
  assert.equal(expandedMovementBonus(s),1);
  for(let i=0;i<4;i++) {
    const now=Math.max(s.now,store(s).nodes.treesap??0);
    s=go(s,A('EXP_GATHER',{target:'forest',id:'treesap',now}));
  }
  assert.equal(s.inventory.treesap,5);
  assert.ok(artifactStatus(s).tier>=2);
  replay(s);
});

test('First sapphire bag upgrade and bond boost use earned local wallet and preserve charge across reloads',()=>{
  const base=early();
  // Fixture only for wallet funding in this unit test, not a bypass action.
  let s={ ...base,sapphires:90 };
  s=go(s,A('STORE_EXPAND',{id:'bag',step:'1'}),A('PET_BOOST',{target:'kapel'}));
  assert.deepEqual([s.sapphires,storageStatus(s).bagLimit,expansionPetStatus(s,'kapel').boost.charges],[20,60,5]);
  no(s,A('STORE_EXPAND',{id:'bag',step:'1'}),A('PET_BOOST',{target:'kapel'}));
  const before=expansionPetStatus(s,'kapel').xp;
  s=gather(s,'dust1');
  assert.equal(expansionPetStatus(s,'kapel').xp-before,7.5);
  assert.equal(expansionPetStatus(s,'kapel').boost.charges,4);
  s=gather(s,'dust1');
  assert.equal(expansionPetStatus(s,'kapel').boost.charges,4);
  assert.equal(expandedTradeBuy(s,'herb',18),18);
});

const walk=(id,target,choice)=>A('EXP_WALK',{id,target,choice});
const toForest=walk('village','forest'), toVillage=walk('forest','village');
const toSwamp=walk('forest','swamp'), fromSwamp=walk('swamp','forest');
const readyPick=(s,id)=>go(s,A('EXP_GATHER',{
  id,target:store(s).scene,now:Math.max(s.now,store(s).nodes[id]||0),
}));
const gatherBase=(s,...ids)=>ids.reduce(gather,s);
const makeFor=(s,orderId,kind)=>pa(go(s,accept(orderId)),kind);
const turnIn=(s,id,choice)=>go(s,sell(s,id,choice));
const repair=(s,id)=>expansionShop(s).offers.find(o=>o.id===id);
const plant=(target,item)=>A('ECON_PLANT',{target,item});
const place=A('PLACE',{position:{x:1050,y:4714},valid:true});

test('Old remote v0.6 receipts replay intact; new actions respect location even before first walk',()=>{
  const start=deep(early());
  // An old EXP_ENTER left the player inside the forest, with a successful
  // remote pickup in its journal. The new build preserves that receipt.
  const previous={...start,history:[...start.history.map(({rules,...a})=>a),A('GATHER',{id:'herb4',now:start.now})]};
  const loaded=loadState({getItem:()=>JSON.stringify(previous)},start.now);
  assert.equal(loaded.inventory.herb,1);
  assert.deepEqual(loaded.history,previous.history);
  no(loaded,g('herb3'),cast('resin1','fire'),baseBuy('hearth'),A('FREE_RESTOCK',{item:'mushroom'}),
    A('FREE_RAW',{item:'herb'}),place);
  const home=go(loaded,toVillage);
  const ready=gatherBase(home,'herb3','mushroom3','mushroom4');
  const cooking=go(ready,demo('salamander'),pet('salamander'),cook('P'),toForest);
  const orderId=cooking.brewing.orderId;
  assert.ok(!expansionPetStatus(cooking,'salamander').branches.heat.ability.available);
  no(cooking,A('PET_ABILITY',{target:'salamander',id:'heat',orderId}),collect(cooking));
  const after=go(cooking,A('TICK',{now:cooking.brewing.readyAt}),toVillage,collect(cooking));
  assert.equal(after.inventory.potion,2);
  assert.equal(after.history.at(-1).rules,'walk1');
  replay(after);
});

test('Compost accelerates growing herbs on each plot, never a flower; goals respect crop identity and storage',()=>{
  let s=go(deep(early()),toVillage,place,buy('bed2'),A('PLANT'));
  s=go(s,A('HARVEST',{now:s.crop.readyAt}),plant('bed','lunarflower'),plant('bed2','herb'));
  const initial=s;
  s=go(s,baseBuy('growth'));
  assert.equal(s.crop.readyAt,initial.crop.readyAt);
  assert.equal(expandedGardenStatus(s).plots[1].remainingMs,60000);
  // Keep the flower ripe, but only the second plot can satisfy this order.
  s=go(s,A('FREE_RAW',{item:'herb'}),A('FREE_RAW',{item:'herb',now:s.now+1}),
    accept('job-P-0'),A('TICK',{now:s.crop.readyAt}));
  assert.equal(freeGoal(s).target,'bed2');
  s=go(s,A('ECON_HARVEST',{target:'bed2'}),shift('DEPOSIT','herb'));
  s=gatherBase(s,'mushroom3','mushroom4');
  assert.equal(freeGoal(s).target,'cauldron');
  s=go(pa(s),shift('DEPOSIT','potion'));
  assert.equal(freeGoal(s).target,'house-chest');
  no(s,sell(s,'job-P-0'));
  s=go(s,shift('WITHDRAW','potion'));
  assert.equal(freeGoal(s).target,'baker');
  s=go(s,toForest);
  no(s,sell(s,'job-P-0'),A('HARVEST'),A('ECON_HARVEST',{target:'bed'}));
  s=turnIn(go(s,toVillage),'job-P-0');
  assert.equal(s.inventory.potion,0);
  replay(s);
});

test('One dryer, real house preview stages, and no repeated lock or price on old bookmarks',()=>{
  let s=go(deep(early()),harvest('forest','forestroot'),toVillage);
  const old=state=>freeUpgrades(state).find(o=>o.id==='dryer');
  assert.equal(old(s).reason,repair(s,'dryer').reason);
  assert.equal(repair(s,'floor').stageAfter,1);
  const withFloor=go(s,buy('floor'));
  assert.equal(repair(withFloor,'window').stageAfter,1);
  assert.equal(repair(withFloor,'facade').stageAfter,3);
  s=go(s,buy('workshop'),A('ECON_PROCESS',{id:'rootpowder'}));
  assert.ok(old(s).available);
  const a=go(s,baseBuy('dryer')),b=go(s,buy('dryer'));
  assert.equal(a.coins,s.coins-100);
  assert.deepEqual(a.free,b.free);
  assert.equal(millStatus(a).amount,2);
  no(a,baseBuy('dryer'),buy('dryer'));
  replay(a);
});

test('Salamander counts common batches, not coatings, and does not stack a saving on the spoon',()=>{
  let s=go(deep(early()),toVillage,demo('salamander'),pet('salamander'),baseBuy('mortar'));
  for(const [kind,ids] of [['A',['herb1','herb2','resin1']],['S',['resin2','dust1']],['B',['mushroom1','mushroom2']]])
    s=pa(gatherBase(s,...ids),kind);
  s=go(gatherBase(s,'herb1','herb2'),A('PET_UPGRADE',{target:'salamander',id:'clean',step:'2'}));
  const p=state=>freeRecipes(state).find(x=>x.kind==='P');
  // Three ordinary batches including Agafya, plus one different recipe.
  assert.equal(s.free.brewSeq,4);
  assert.equal(s.free.commonBrews,3);
  assert.deepEqual(p(s).needs,{herb:1,mushroom:2});
  const spoon={...s,free:{...s.free,premium:{spoon:true},spoonUses:2}};
  assert.deepEqual(p(spoon).needs,{herb:1,mushroom:2});
  s=pa(gatherBase(s,'herb3','mushroom1','mushroom2'));
  assert.deepEqual(p(s).needs,{herb:2,mushroom:2});
  replay(s);
});

test('A complete optional 13-sale route earns the modeled 280 / 380 / 420 without a paid boost or calendar gate',()=>{
  // Timers are advanced to actual readiness, never an estimate of human playtime.
  let s=go(tutorial(),A('EXPANSION_START'));
  const deliver=(id,kind,choice)=>{ s=turnIn(makeFor(s,id,kind),id,choice); };
  const pick=(...items)=>{for(const id of items) s=readyPick(s,id);};
  const solve=(area,steps)=>{for(const [id,choice] of steps) s=go(s,puzzle(area,id,choice));};
  const check=(chapter,opening,spent)=>{
    assert.equal(s.coins-opening+spent,expansionBudget[chapter].income);
    assert.equal(s.sapphires,5);
    assert.ok(s.now-NOW<86400000);
    assert.ok(!s.history.some(a=>a.type==='EXP_ENTER'||a.type==='EXP_EXIT'||a.type==='PET_DEMO'));
    replay(s);
  };
  // Village: pay for one real repair and a working garden, not a cutscene.
  s=gatherBase(s,'herb2','herb3','mushroom2','mushroom3');
  deliver('job-story-agafya','P');
  assert.equal(expansionShop(s).suggested,'floor');
  s=go(fox(s),place,A('PLANT'),walk('village','garden'));
  solve('garden',[['mirror-west','1'],['mirror-east','3']]);
  s=go(s,walk('garden','village'),walk('village','mill'));
  solve('mill',[['stone-west','bank'],['stone-east','bank'],['gate-west','open'],['gate-center','closed'],['gate-east','open']]);
  s=go(s,walk('mill','chamber'));
  solve('chamber',[['mural','inspect'],['record','inspect'],['ember-roots','fire'],['ember-moon','fire'],['ember-tide','fire']]);
  s=go(s,walk('chamber','mill'),walk('mill','village'),buy('floor'),baseBuy('hearth'));
  s=gatherBase(s,'herb4','herb5','mushroom4','mushroom5');
  deliver('job-story-veda','P');
  s=go(s,accept('job-story-goran'),cast('seal','fire'),cast('seal','telekinesis'),
    A('HARVEST',{now:Math.max(s.now,s.crop.readyAt)}));
  s=turnIn(pa(gatherBase(s,'mushroom1','mushroom6')),'job-story-goran');
  s=gatherBase(s,'herb1','herb2','mushroom2','mushroom3');
  deliver('job-story-lada','P');
  s=magic2(go(s,shift('DEPOSIT','dust')));
  assert.equal(homeInventory(s).dust||0,0);
  check(1,0,40+30+35+60);

  const forestOpening=s.coins;
  s=go(s,walk('village','forest','fire'));
  solve('forest',[['root-trace','inspect'],['fawn','life']]);
  s=go(s,pet('veresk'));
  solve('forest',[['tree-stones','telekinesis'],['tree-bramble','fire'],['tree-roots','veresk'],['tree-heart','life']]);
  pick('forestroot','pollen','treesap');
  assert.deepEqual(freeBoard(s).filter(q=>q.recommended).map(q=>q.kind),['R']);
  s=go(s,toVillage,shift('DEPOSIT','pollen'));
  s=gatherBase(s,'herb3');
  deliver('job-R-0','R');
  assert.equal(expansionShop(s).suggested,'workshop');
  s=go(s,buy('workshop'),toForest);
  pick('forestroot');
  s=go(s,toVillage,A('ECON_PROCESS',{id:'rootpowder'}),accept('job-O-0'));
  assert.equal(freeGoal(s).target,'forestroot');
  assert.equal(freeGoal(s).scene,'forest');
  s=go(s,toForest);
  pick('forestroot','pollen');
  s=go(s,toVillage);
  s=turnIn(pa(gatherBase(s,'resin1'),'O'),'job-O-0');
  s=gatherBase(s,'herb4','herb5');
  deliver('job-A-0','A');
  s=gatherBase(s,'resin2','mushroom4','mushroom5');
  deliver('job-B-0','B');
  s=gatherBase(s,'herb1','herb2','mushroom1','mushroom2');
  deliver('job-P-0','P');
  s=go(s,buy('bed2'),buy('dryer'),toForest,puzzle('forest','swamp-trace','inspect'));
  check(2,forestOpening,90+70+100);

  const bogOpening=s.coins;
  s=go(s,toSwamp,puzzle('swamp','herbalist','talk'),pet('kapel'),
    puzzle('swamp','swamp-water','kapel'),pet('veresk'),puzzle('swamp','swamp-roots','veresk'));
  solve('swamp',[['reflect-leaf','inspect'],['reflect-eye','inspect'],['reflect-moon','inspect'],
    ['owl','rescue'],['astral-echo','astral']]);
  pick('marshreed','mistflower','astraldust');
  assert.deepEqual(freeBoard(s).filter(q=>q.recommended).map(q=>q.kind),['M']);
  s=go(s,fromSwamp,toVillage);
  s=makeFor(gatherBase(s,'herb3'),'job-M-0','M');
  assert.equal(freeGoal(s).scene,'swamp');
  no(s,sell(s,'job-M-0'));
  s=turnIn(go(s,toForest,toSwamp),'job-M-0');
  assert.equal(expansionShop(s).suggested,'facade');
  pick('marshreed','mistflower');
  s=go(s,fromSwamp,toVillage);
  deliver('job-L-0','L');
  s=go(s,toForest,toSwamp);
  pick('mistflower');
  s=go(s,fromSwamp,toVillage);
  s=gatherBase(s,'herb4');
  deliver('job-M-1','M');
  s=gatherBase(s,'herb1','herb2','mushroom1','mushroom2');
  deliver('job-marfa','P','discount');
  s=go(s,buy('facade'),A('TICK',{now:s.now+45000}));
  assert.equal(expansionShop(s).stage,3);
  assert.equal(freeBoard(s).find(q=>q.kind==='M').pay,95);
  assert.equal(s.orders,13);
  check(3,bogOpening,150);
});

const gem=id=>A('ECON_PREMIUM',{id});
const gift=A('ECON_TRIAL_GIFT',{id:'estate'});
const at=now=>A('TICK',{now});
const greenhouse=s=>expandedGardenStatus(s).plots.find(p=>p.id==='greenhouse');
const collectHouse=A('ECON_HARVEST',{target:'greenhouse'});
const sellPotions=(s,count)=>{
  for(let i=0;i<count;i++){
    const id='job-P-'+(s.free.turns.P||0);
    s=turnIn(makeFor(gatherBase(s,'herb1','herb2','mushroom1','mushroom2'),id,'P'),id);
  }
  return s;
};

test('Each repair is independent; a display case alone never turns a shack into a shop',()=>{
  const s=go(deep(early()),toVillage);
  for(const id of ['floor','window','roof','showcase']){
    const next=go(s,buy(id),at(s.now+30000));
    assert.ok(hasExpansionUpgrade(next,id));
    assert.equal(houseStage(next),1);
    for (const other of ['floor','window','roof','facade'].filter(o=>o!==id))
      assert.equal(hasExpansionUpgrade(next,other),false);
  }
  const basic=go(s,buy('window'),buy('floor'));
  assert.equal(repair(basic,'roof').stageAfter,2);
  const building=replay(go(basic,buy('roof'),at(s.now+29999)));
  assert.equal(houseStage(building),1);
  const done=go(building,at(s.now+30000));
  assert.equal(houseStage(done),2);
  const shop=go(sellPotions(done,3),buy('facade'));
  assert.equal(houseStage(go(shop,at(shop.now+44999))),2);
  assert.equal(houseStage(replay(go(shop,at(shop.now+45000)))),3);
});

test('A week of earned sapphires buys a fitting normally; trial credit requires the explicit trial7 boundary',()=>{
  const tutorial7=tutorial();
  for(const id of [undefined,'trial5','trial6','trial7']){
    const data={...tutorial7,history:tutorial7.history.map(a=>a.type==='FREE_START'?{...a,id}:a)};
    const prior=loadState({getItem:()=>JSON.stringify(data)},data.now);
    assert.ok(prior.free);
    assert.equal(estateTrialGrant(prior),null);
    no(prior,gift,gem('gemfloor'));
    if(id!=='trial7') no(prior,A('EXPANSION_START'));
  }
  const base=first(go(tutorial7,A('EXPANSION_START')));
  no(base,A('ECON_TRIAL_GIFT',{id:'other'}),buy('gemfloor'),gem('floor'));
  let s=go(base,buy('floor'));
  no(s,gem('gemfloor'));
  for(let i=0;i<7;i++) s=go(s,A('DAILY',{now:base.now+i*86400000}));
  assert.equal(s.sapphires,80);
  s=replay(go(s,gem('gemfloor')));
  assert.equal(s.sapphires,30);
  assert.equal(estateTrialGrant(s).claimed,false);
  assert.equal(freeRecipes(s).find(r=>r.kind==='P').ms,54000);
  no(s,gem('gemfloor'),A('FREE_PREMIUM',{id:'gemfloor'}));
  const credited=replay(go(base,gift));
  assert.deepEqual(wallet(credited),[base.coins,base.sapphires+550,base.xp,base.orders]);
  assert.equal(estateTrialGrant(credited).available,false);
  no(credited,gift,gem('gemfloor'),gem('gemwindow'),gem('gemroof'),gem('gemglass'),buy('greenhouse'));
});

test('A free path unlocks land and a fourth manual planting after 180 XP; seed, watering, timer and harvest persist',()=>{
  const village=go(deep(early()),toVillage);
  no(village,buy('land'),buy('bed2'),buy('greenhouse'),plant('greenhouse','herb'));
  let s=go(sellPotions(village,1),place,buy('bed2'),buy('land'));
  assert.match(repair(s,'greenhouse').reason,/180/);
  no(s,buy('greenhouse'));
  s=sellPotions(s,4);
  no(s,A('ECON_BUY',{id:'greenhouse',target:'plot1'}));
  const start=replay(go(s,buy('greenhouse')));
  assert.equal(start.coins,s.coins-160);
  const finish=repair(start,'greenhouse').finishAt;
  assert.equal(finish,start.now+60000);
  const underConstruction=go(start,at(finish-1));
  assert.equal(greenhouse(underConstruction),undefined);
  no(underConstruction,plant('greenhouse','herb'),buy('greenhouse'),collectHouse);
  s=replay(go(underConstruction,at(finish)));
  assert.equal(expandedGardenStatus(s).plots.length,4);
  assert.equal(new Set(expandedGardenStatus(s).plots.map(p=>p.x)).size,4);
  assert.deepEqual(store(s).economy.plots.greenhouse,{...greenhousePoint,crop:null});
  assert.equal(s.sapphires,5);
  assert.equal(greenhouse(s).plants.find(p=>p.id==='herb').ms,72000);
  s=go(sellPotions(s,3),buy('irrigation'),shift('DEPOSIT','seedLunarflower'),
    plant('bed','herb'),plant('bed2','herb'),plant('bed3','herb'),plant('greenhouse','lunarflower'));
  no(s,collectHouse,plant('greenhouse','herb'),buy('greenhouse'));
  assert.equal(homeInventory(s).seedLunarflower||0,0);
  assert.equal(greenhouse(s).remainingMs,96000);
  const step=String(s.now), water=A('ECON_WATER',{target:'greenhouse',step});
  no(s,{...water,step:'0'});
  const watered=replay(go(s,water));
  assert.equal(greenhouse(watered).remainingMs,72000);
  assert.equal(watered.crop.readyAt,s.now+90000);
  no(watered,water);
  const away=go(watered,toForest,at(s.now+72000));
  no(away,collectHouse,plant('greenhouse','herb'));
  const ripe=replay(go(away,toVillage));
  assert.ok(greenhouse(ripe).ready);
  assert.equal(ripe.inventory.lunarflower||0,0);
  const done=replay(go(ripe,collectHouse));
  assert.equal(done.inventory.lunarflower,2);
  assert.equal(done.inventory.seedLunarflower,1);
  assert.equal(greenhouse(done).crop,null);
  assert.equal(done.harvests,ripe.harvests+1);
  no(done,collectHouse);
});

test('All four sapphire fittings are permanent, priced once, require finished projects and leave running timers alone',()=>{
  const afterForest=go(deep(early()),toVillage);
  let s=sellPotions(afterForest,9);
  const terms=estateGemOffers(s).filter(q=>q.id!=='glassseedbed');
  assert.deepEqual(terms.map(q=>[q.id,q.baseId,q.price]),[
    ['gemfloor','floor',50],['gemwindow','window',100],['gemroof','roof',150],['gemglass','greenhouse',250],
  ]);
  const cash=s.sapphires;
  s=go(s,gift,place,buy('bed2'),buy('land'),buy('greenhouse'),buy('roof'),A('PLANT'));
  s=go(gatherBase(s,'herb3','herb4','mushroom3','mushroom4'),cook('P'));
  const firstBrew=s.brewing,originalCrop=s.crop;
  s=go(s,buy('floor'),buy('window'),gem('gemfloor'),gem('gemwindow'));
  assert.deepEqual(s.brewing,firstBrew);
  assert.equal(freeRecipes(s).find(r=>r.kind==='P').ms,54000);
  assert.equal(freeRecipes(s).find(r=>r.kind==='R').ms,75000);
  assert.equal(expandedHeatWindow(s),.07);
  assert.ok(Math.abs(brewStatus(s).zoneStart-.28)<1e-8);
  assert.ok(Math.abs(brewStatus(s).zoneEnd-.77)<1e-8);
  no(s,gem('gemroof'),gem('gemglass'));
  s=replay(go(s,at(s.now+30000),gem('gemroof')));
  no(s,gem('gemglass'));
  assert.deepEqual(s.crop,originalCrop);
  assert.equal(growthStatus(s).growMs,72900);
  s=go(s,collect(s),plant('greenhouse','herb'));
  assert.equal(greenhouse(s).remainingMs,58320);
  const before=greenhouse(s).crop;
  s=replay(go(s,gem('gemglass')));
  assert.equal(s.sapphires,cash);
  assert.deepEqual(greenhouse(s).crop,before);
  for(const q of terms) {
    assert.ok(hasExpansionUpgrade(s,q.id));
    no(s,gem(q.id),buy(q.id));
  }
  no(s,gift);
  s=replay(go(s,at(before.readyAt),collectHouse,plant('greenhouse','herb'),plant('bed2','herb')));
  assert.equal(greenhouse(s).remainingMs,49572);
  assert.equal(expandedGardenStatus(s).plots.find(p=>p.id==='bed2').remainingMs,72900);
});

test('The legacy hearth charm is listed exactly once, with its old gate, cost and save key',()=>{
  assert.equal(hearthCharm(tutorial()),null);
  const start=go(early(),gift);
  const charms=[...estateGemOffers(start),hearthCharm(start)];
  assert.equal(charms.filter(q=>q.id==='enchantedhearth').length,1);
  assert.deepEqual(expansionPremium(start).filter(q=>q.baseId),charms);
  no(start,gem('enchantedhearth'));
  const ready=magic2(start);
  assert.equal(hearthCharm(ready).price,250);
  assert.equal(hearthCharm(ready).baseId,'hearth');
  const end=replay(go(ready,gem('enchantedhearth')));
  assert.equal(end.sapphires,ready.sapphires-250);
  assert.ok(store(end).economy.enchantedhearth);
  assert.equal(freeRecipes(end).find(r=>r.kind==='P').ms,51000);
  no(end,gem('enchantedhearth'));
});

test('Buying the basic hearth mid-brew cannot retroactively apply new floors; historic hearth receipts still replay',()=>{
  const raw=gatherBase(early(),'herb3','herb4','mushroom3','mushroom4');
  const started=go(raw,cook('P'),buy('floor'));
  const normal=replay(go(started,baseBuy('hearth')));
  const gems=replay(go(started,gift,gem('gemfloor'),baseBuy('hearth')));
  for(const s of [normal,gems]) assert.equal(s.brewing.readyAt-s.now,45000);
  assert.equal(freeRecipes(gems).find(r=>r.kind==='P').ms,39000);
  const old=JSON.parse(JSON.stringify(normal));
  delete old.history.at(-1).step;
  const restored=loadState({getItem:()=>JSON.stringify(old)},old.now);
  assert.equal(restored.brewing.readyAt-old.now,42000);
  replay(restored);
});

const bank=id=>A('ECON_BANK',{id});

test('Local bank requires rescue, Trial 7 and its expansion boundary; no credit on entry',()=>{
  const rescued=tutorial();
  no(initialState(NOW),bank('50'));
  for(const id of [undefined,'trial','trial5','trial6','trial7']){
    const history=rescued.history.map(e=>e.type==='FREE_START'?{...e,id}:e);
    const prior=loadState({getItem:()=>JSON.stringify({...rescued,history})},rescued.now);
    assert.ok(prior.free);
    no(prior,bank('50'));
    if(id!=='trial7')no(prior,A('EXPANSION_START'));
  }
  const expanded=go(rescued,A('EXPANSION_START'));
  assert.equal(expanded.sapphires,rescued.sapphires);
  assert.equal(estateTrialGrant(expanded).available,true);
});

test('All five test packs repeat at their fixed totals, without minting coins or progression',()=>{
  let s=go(tutorial(),A('EXPANSION_START'));
  for(const [id,amount] of [['50',50],['100',100],['250',275],['500',575],['1000',1200],['50',50]]){
    const before=s;
    s=go(before,{...bank(id),now:before.now+1000,amount:900000,price:0,bonus:1000});
    const receipt={type:'ECON_BANK',now:s.now,id,rules:'walk1'};
    assert.deepEqual(s,{...before,now:s.now,sapphires:before.sapphires+amount,history:[...before.history,receipt]});
  }
  // Old saves still derive the real balance from play and the fixed pack table.
  const forged={...s,sapphires:1,history:s.history.map(a=>a.type==='ECON_BANK'?{...a,amount:1}:a)};
  assert.deepEqual(loadState({getItem:()=>JSON.stringify(forged)},s.now),s);
  replay(s);
  no(s,gem('gemfloor'),gem('gemglass'),buy('greenhouse'));
});

test('Unknown/invalid bundles and overflowing top-ups fail atomically without partial grants',()=>{
  const s=go(tutorial(),A('EXPANSION_START'));
  no(s,...[undefined,50,'','0','-50','050','50.0','50 ','999999','__proto__','constructor'].map(bank));
  for(const sapphires of [-1,0.5,NaN,Infinity,999950,Number.MAX_SAFE_INTEGER])no({...s,sapphires},bank('50'));
  const close=go({...s,sapphires:999949},bank('50'));
  assert.equal(close.sapphires,999999);
  no(close,bank('50'));
});

test('Both old one-time gift and repeatable packs share one spendable wallet; gifts never reset',()=>{
  const base=first(go(tutorial(),A('EXPANSION_START')));
  const built=go(base,buy('floor'));
  no(built,gem('gemfloor'));
  const tested=replay(go(built,bank('50'),gem('gemfloor')));
  assert.equal(tested.sapphires,built.sapphires);
  assert.equal(estateTrialGrant(tested).available,true);
  no(tested,gem('gemfloor'));
  const old=replay(go(built,gift));
  const plus=replay(go(old,bank('50'),bank('100')));
  assert.equal(plus.sapphires,built.sapphires+700);
  no(plus,gift);
  const also=replay(go(tested,gift,bank('100')));
  assert.equal(also.sapphires,built.sapphires+650);
  no(also,gift);
});
