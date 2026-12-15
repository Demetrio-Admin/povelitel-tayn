import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialState,loadState,saveState,reduce} from '../src/economy/state.js';
import {freeBoard,freeRecipes,freeSource} from '../src/economy/freeEconomy.js';
import {expansionStatus} from '../src/economy/expansionProgress.js';
import {
  expandedGardenStatus, expansionBudget, expansionShop, hasExpansionUpgrade, expansionPetStatus, artifactStatus,
  expandedHeatWindow, expandedMovementBonus, lifeTrial, millStatus, expandedTradeBuy, expansionPremium,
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

test('Nominal optional investment rows match 620/730/980; legacy spoon and dryer are not repurchased',()=>{
  let s=go(tutorial(),A('EXPANSION_START'));
  for (const day of [1,2,3]) {
    const budget=expansionBudget[day];
    assert.equal(expansionShop(s).offers.filter(o=>o.day===day).reduce((sum,o)=>sum+o.price,0)+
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
